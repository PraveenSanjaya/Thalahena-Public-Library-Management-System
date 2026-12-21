package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.service;

import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.config.PayHereProperties;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto.*;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.*;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.repository.FinePaymentRepository;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.repository.FineRepository;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Core service for Fine Payments across PayHere, Cash, and Bank Transfer.
 * Enforces server-side amount calculation, ownership checks, pessimistic locking,
 * idempotent PayHere callbacks, and safe bank receipt file storage.
 */
@Service
public class FinePaymentService {

    private static final Logger logger = LoggerFactory.getLogger(FinePaymentService.class);
    private static final long MAX_SLIP_SIZE_BYTES = 5L * 1024L * 1024L; // 5 MB
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".pdf");
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "application/pdf"
    );
    private static final List<PaymentStatus> BLOCKING_STATUSES = List.of(
            PaymentStatus.SUCCESS, PaymentStatus.PENDING_VERIFICATION
    );

    @Autowired
    private FineRepository fineRepository;

    @Autowired
    private FinePaymentRepository finePaymentRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PayHereProperties payHereProperties;

    @Autowired
    private PayHereSignatureService signatureService;

    @Autowired
    private NotificationService notificationService;

    @Value("${upload.path:uploads}")
    private String uploadBasePath;

    @Value("${library.bank.name:Bank of Ceylon (BOC)}")
    private String libraryBankName;

    @Value("${library.bank.branch:Battaramulla / Thalahena Branch}")
    private String libraryBankBranch;

    @Value("${library.bank.account-name:Thalahena Public Library Fine Collection Account}")
    private String libraryBankAccountName;

    @Value("${library.bank.account-number:000123456789}")
    private String libraryBankAccountNumber;

    // ── Member Overview & History ────────────────────────────────────────────

    @Transactional(readOnly = true)
    public MemberFinesOverviewDTO getMemberFinesOverview(Long memberId) {
        List<Fine> fines = fineRepository.findByMemberIdOrderByIdDesc(memberId);
        List<FineDTO> fineDTOs = fines.stream().map(this::toFineDTO).collect(Collectors.toList());

        long outstandingCount = fines.stream().filter(f -> f.getStatus() == FineStatus.UNPAID).count();
        long paidCount = fines.stream().filter(f -> f.getStatus() == FineStatus.PAID).count();

        BigDecimal totalOutstanding = fines.stream()
                .filter(f -> f.getStatus() == FineStatus.UNPAID && f.getAmount() != null)
                .map(f -> toMoney(f.getAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        List<FinePayment> memberPayments = finePaymentRepository.findByMemberIdOrderByCreatedAtDesc(memberId);
        long pendingPayments = memberPayments.stream()
                .filter(p -> p.getPaymentStatus() == PaymentStatus.PENDING
                        || p.getPaymentStatus() == PaymentStatus.PENDING_VERIFICATION)
                .count();

        Map<String, String> bankInfo = new LinkedHashMap<>();
        bankInfo.put("bankName", libraryBankName);
        bankInfo.put("branchName", libraryBankBranch);
        bankInfo.put("accountName", libraryBankAccountName);
        bankInfo.put("accountNumber", libraryBankAccountNumber);

        MemberFinesOverviewDTO overview = new MemberFinesOverviewDTO();
        overview.setFines(fineDTOs);
        overview.setOutstandingFinesCount(outstandingCount);
        overview.setPaidFinesCount(paidCount);
        overview.setPendingPaymentsCount(pendingPayments);
        overview.setTotalOutstandingAmount(totalOutstanding);
        overview.setPayHereConfigured(payHereProperties.isConfigured());
        overview.setPayHereSandbox(payHereProperties.isSandbox());
        overview.setBankAccountInfo(bankInfo);
        return overview;
    }

    @Transactional(readOnly = true)
    public List<PaymentDTO> getMemberPayments(Long memberId) {
        return finePaymentRepository.findByMemberIdOrderByCreatedAtDesc(memberId).stream()
                .map(this::toPaymentDTO)
                .collect(Collectors.toList());
    }

    // ── A. PayHere Online Payment ────────────────────────────────────────────

    @Transactional
    public PayHereInitiateResponse initiatePayHerePayment(Long authenticatedMemberId, List<Long> requestedFineIds) {
        if (!payHereProperties.isConfigured()) {
            throw new IllegalStateException("PayHere payment gateway is not configured on the server. Please set PAYHERE_MERCHANT_ID and PAYHERE_MERCHANT_SECRET.");
        }

        List<Long> fineIds = normalizeFineIds(requestedFineIds);
        User member = userRepository.findById(authenticatedMemberId)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated member not found"));

        List<Fine> fines = lockAndValidateMemberUnpaidFines(authenticatedMemberId, fineIds);
        BigDecimal totalAmount = calculateTrustedTotal(fines);

        String orderId = generateOrderId();
        String paymentRef = generatePaymentReference("PH");

        FinePayment payment = new FinePayment();
        payment.setPaymentReference(paymentRef);
        payment.setMember(member);
        payment.setAmount(totalAmount);
        payment.setCurrency(payHereProperties.getCurrency());
        payment.setPaymentMethod(PaymentMethod.PAYHERE);
        payment.setPaymentStatus(PaymentStatus.PENDING);
        payment.setGatewayOrderId(orderId);
        for (Fine fine : fines) {
            payment.addAllocation(fine, toMoney(fine.getAmount()));
        }

        FinePayment saved = finePaymentRepository.save(payment);

        String hash = signatureService.generateCheckoutHash(
                payHereProperties.getMerchantId(),
                orderId,
                totalAmount,
                payHereProperties.getCurrency(),
                payHereProperties.getMerchantSecret()
        );

        String itemsSummary = fines.size() == 1
                ? "Library Fine #" + fines.get(0).getId()
                : "Library Fines (" + fines.stream().map(f -> "#" + f.getId()).collect(Collectors.joining(", ")) + ")";

        PayHereInitiateResponse resp = new PayHereInitiateResponse();
        resp.setPaymentId(saved.getId());
        resp.setPaymentReference(saved.getPaymentReference());
        resp.setCheckoutUrl(payHereProperties.getCheckoutUrl());
        resp.setSandbox(payHereProperties.isSandbox());
        resp.setMerchantId(payHereProperties.getMerchantId());
        resp.setReturnUrl(payHereProperties.getReturnUrl());
        resp.setCancelUrl(payHereProperties.getCancelUrl());
        resp.setNotifyUrl(payHereProperties.getNotifyUrl());
        resp.setOrderId(orderId);
        resp.setItems(itemsSummary);
        resp.setCurrency(payHereProperties.getCurrency());
        resp.setAmount(signatureService.formatAmount(totalAmount));
        resp.setFirstName(nonBlankOrDefault(member.getFirstName(), member.getUsername()));
        resp.setLastName(nonBlankOrDefault(member.getLastName(), "Member"));
        resp.setEmail(member.getEmail());
        resp.setPhone(nonBlankOrDefault(member.getPhone(), "0770000000"));
        resp.setAddress("Thalahena, Battaramulla");
        resp.setCity("Colombo");
        resp.setCountry("Sri Lanka");
        resp.setHash(hash);

        logger.info("Initiated PayHere order={} paymentRef={} memberId={} amount={} {}",
                orderId, paymentRef, authenticatedMemberId, resp.getAmount(), resp.getCurrency());
        return resp;
    }

    /**
     * Handles server-to-server PayHere notify callback.
     * Strictly verifies merchant_id, order_id, currency, exact amount, and md5sig.
     * Idempotent: repeated callbacks never duplicate payments or corrupt finalized fines.
     */
    @Transactional
    public PaymentDTO handlePayHereNotification(Map<String, String> params) {
        String merchantId = params.get("merchant_id");
        String orderId = params.get("order_id");
        String paymentId = params.get("payment_id");
        String payhereAmount = params.get("payhere_amount");
        String payhereCurrency = params.get("payhere_currency");
        String statusCode = params.get("status_code");
        String md5sig = params.get("md5sig");

        if (merchantId == null || orderId == null || payhereAmount == null
                || payhereCurrency == null || statusCode == null || md5sig == null) {
            throw new IllegalArgumentException("Missing required PayHere notification parameters");
        }

        if (!payHereProperties.isConfigured() || !payHereProperties.getMerchantId().equals(merchantId)) {
            logger.warn("PayHere notify rejected: invalid merchant_id for order={}", orderId);
            throw new SecurityException("Invalid PayHere merchant ID");
        }

        boolean validSig = signatureService.verifyNotifySignature(
                merchantId, orderId, payhereAmount, payhereCurrency, statusCode,
                payHereProperties.getMerchantSecret(), md5sig
        );
        if (!validSig) {
            logger.warn("PayHere notify rejected: invalid md5sig for order={}", orderId);
            throw new SecurityException("Invalid PayHere notification signature");
        }

        FinePayment payment = finePaymentRepository.findByGatewayOrderIdForUpdate(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown PayHere order ID: " + orderId));

        if (!payment.getCurrency().equalsIgnoreCase(payhereCurrency)) {
            logger.warn("PayHere notify rejected: currency mismatch order={} expected={} got={}",
                    orderId, payment.getCurrency(), payhereCurrency);
            throw new IllegalArgumentException("Currency mismatch");
        }

        BigDecimal notifiedAmount;
        try {
            notifiedAmount = new BigDecimal(payhereAmount).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Invalid notification amount format");
        }

        if (payment.getAmount().compareTo(notifiedAmount) != 0) {
            logger.warn("PayHere notify rejected: amount mismatch order={} expected={} got={}",
                    orderId, payment.getAmount(), notifiedAmount);
            throw new IllegalArgumentException("Payment amount mismatch");
        }

        // Idempotency guard: already finalized as SUCCESS
        if (payment.getPaymentStatus() == PaymentStatus.SUCCESS) {
            if ("-3".equals(statusCode)) {
                payment.setPaymentStatus(PaymentStatus.REFUNDED);
                payment.setGatewayStatusCode(statusCode);
                finePaymentRepository.save(payment);
                logger.warn("PayHere chargeback recorded for order={}", orderId);
            } else {
                logger.info("Duplicate PayHere notification ignored idempotently for finalized order={}", orderId);
            }
            return toPaymentDTO(payment);
        }

        payment.setGatewayPaymentId(paymentId);
        payment.setGatewayStatusCode(statusCode);

        switch (statusCode) {
            case "2" -> {
                // Only status_code = 2 represents verified successful payment
                List<Long> fineIds = payment.getAllocations().stream()
                        .map(a -> a.getFine().getId())
                        .collect(Collectors.toList());
                List<Fine> lockedFines = fineRepository.findAllByIdInForUpdate(fineIds);
                LocalDate today = LocalDate.now();
                for (Fine fine : lockedFines) {
                    if (fine.getStatus() == FineStatus.UNPAID) {
                        fine.setStatus(FineStatus.PAID);
                        fine.setPaidDate(today);
                        fineRepository.save(fine);
                    }
                }
                payment.setPaymentStatus(PaymentStatus.SUCCESS);
                payment.setVerifiedAt(LocalDateTime.now());
                if (payment.getReceiptNumber() == null) {
                    payment.setReceiptNumber(generateReceiptNumber());
                }
                finePaymentRepository.save(payment);
                sendMemberNotification(
                        payment.getMember().getId(),
                        "Online Fine Payment Successful",
                        "Your PayHere payment of LKR " + signatureService.formatAmount(payment.getAmount())
                                + " (Receipt " + payment.getReceiptNumber() + ") has been confirmed.",
                        "PAYMENT_SUCCESS"
                );
                logger.info("PayHere payment confirmed SUCCESS order={} receipt={}", orderId, payment.getReceiptNumber());
            }
            case "0" -> {
                payment.setPaymentStatus(PaymentStatus.PENDING);
                finePaymentRepository.save(payment);
            }
            case "-1" -> {
                payment.setPaymentStatus(PaymentStatus.CANCELLED);
                finePaymentRepository.save(payment);
            }
            case "-2" -> {
                payment.setPaymentStatus(PaymentStatus.FAILED);
                finePaymentRepository.save(payment);
            }
            case "-3" -> {
                payment.setPaymentStatus(PaymentStatus.REFUNDED);
                finePaymentRepository.save(payment);
            }
            default -> throw new IllegalArgumentException("Unsupported PayHere status_code: " + statusCode);
        }

        return toPaymentDTO(payment);
    }

    // ── B. Payment at Library – Cash Payment (Staff/Admin) ───────────────────

    @Transactional
    public PaymentDTO recordCashPayment(Long staffUserId, CashPaymentRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Cash payment request is required");
        }
        List<Long> requestedIds = new ArrayList<>();
        if (request.getFineIds() != null && !request.getFineIds().isEmpty()) {
            requestedIds.addAll(request.getFineIds());
        } else if (request.getFineId() != null) {
            requestedIds.add(request.getFineId());
        }
        List<Long> fineIds = normalizeFineIds(requestedIds);

        if (request.getAmountReceived() == null || request.getAmountReceived().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Amount received must be greater than zero");
        }

        User staff = userRepository.findById(staffUserId)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated staff user not found"));
        if (staff.getRole() != Role.STAFF && staff.getRole() != Role.ADMIN) {
            throw new AccessDeniedException("Only authorized staff or administrators can record cash payments");
        }

        List<Fine> fines = fineRepository.findAllByIdInForUpdate(fineIds);
        if (fines.size() != fineIds.size()) {
            throw new IllegalArgumentException("One or more specified fines were not found");
        }

        Long memberId = null;
        User member = null;
        for (Fine fine : fines) {
            if (fine.getStatus() != FineStatus.UNPAID) {
                throw new IllegalArgumentException("Fine #" + fine.getId() + " is not unpaid (current status: " + fine.getStatus() + ")");
            }
            if (finePaymentRepository.existsByFineIdAndStatusIn(fine.getId(), BLOCKING_STATUSES)) {
                throw new IllegalArgumentException("Fine #" + fine.getId() + " already has a confirmed or pending-verification payment");
            }
            User fineOwner = fine.getTransaction() != null ? fine.getTransaction().getUser() : null;
            if (fineOwner == null) {
                throw new IllegalArgumentException("Fine #" + fine.getId() + " has no associated member");
            }
            if (memberId == null) {
                memberId = fineOwner.getId();
                member = fineOwner;
            } else if (!memberId.equals(fineOwner.getId())) {
                throw new IllegalArgumentException("All fines in a single cash payment must belong to the same member");
            }
        }

        BigDecimal expectedTotal = calculateTrustedTotal(fines);
        BigDecimal received = request.getAmountReceived().setScale(2, RoundingMode.HALF_UP);
        if (received.compareTo(expectedTotal) > 0) {
            throw new IllegalArgumentException("Amount received (LKR " + received + ") exceeds the outstanding fine amount (LKR " + expectedTotal + ")");
        }
        if (received.compareTo(expectedTotal) < 0) {
            throw new IllegalArgumentException("Amount received (LKR " + received + ") is less than the outstanding fine amount (LKR " + expectedTotal + ")");
        }

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        FinePayment payment = new FinePayment();
        payment.setPaymentReference(generatePaymentReference("CASH"));
        payment.setReceiptNumber(generateReceiptNumber());
        payment.setMember(member);
        payment.setAmount(expectedTotal);
        payment.setCurrency("LKR");
        payment.setPaymentMethod(PaymentMethod.CASH);
        payment.setPaymentStatus(PaymentStatus.SUCCESS);
        payment.setTransactionDate(today);
        payment.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);
        payment.setReceivedByStaff(staff);
        payment.setVerifiedByStaff(staff);
        payment.setVerifiedAt(now);

        for (Fine fine : fines) {
            payment.addAllocation(fine, toMoney(fine.getAmount()));
            fine.setStatus(FineStatus.PAID);
            fine.setPaidDate(today);
            fineRepository.save(fine);
        }

        FinePayment saved = finePaymentRepository.save(payment);

        sendMemberNotification(
                member.getId(),
                "Cash Fine Payment Confirmed",
                "Your cash payment of LKR " + signatureService.formatAmount(expectedTotal)
                        + " was confirmed by " + formatFullName(staff)
                        + ". Receipt: " + saved.getReceiptNumber(),
                "PAYMENT_SUCCESS"
        );

        logger.info("Cash payment recorded receipt={} staffId={} memberId={} amount={}",
                saved.getReceiptNumber(), staffUserId, member.getId(), expectedTotal);
        return toPaymentDTO(saved);
    }

    // ── C. Bank Transfer – Member Submission & Staff Verification ────────────

    @Transactional
    public PaymentDTO submitBankTransfer(Long authenticatedMemberId,
                                         List<Long> requestedFineIds,
                                         BigDecimal amountTransferred,
                                         String bankName,
                                         String bankReference,
                                         LocalDate transactionDate,
                                         String notes,
                                         MultipartFile slipFile) {
        List<Long> fineIds = normalizeFineIds(requestedFineIds);
        if (bankName == null || bankName.isBlank()) {
            throw new IllegalArgumentException("Bank name is required");
        }
        if (bankReference == null || bankReference.isBlank()) {
            throw new IllegalArgumentException("Bank transaction/reference number is required");
        }
        String cleanRef = bankReference.trim();
        if (finePaymentRepository.existsByBankReferenceIgnoreCase(cleanRef)) {
            throw new IllegalArgumentException("This bank transaction reference has already been submitted");
        }
        if (transactionDate == null) {
            throw new IllegalArgumentException("Transaction date is required");
        }
        if (transactionDate.isAfter(LocalDate.now())) {
            throw new IllegalArgumentException("Transaction date cannot be in the future");
        }
        if (amountTransferred == null || amountTransferred.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Transferred amount must be greater than zero");
        }

        User member = userRepository.findById(authenticatedMemberId)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated member not found"));

        List<Fine> fines = lockAndValidateMemberUnpaidFines(authenticatedMemberId, fineIds);
        BigDecimal expectedTotal = calculateTrustedTotal(fines);
        BigDecimal submitted = amountTransferred.setScale(2, RoundingMode.HALF_UP);
        if (submitted.compareTo(expectedTotal) != 0) {
            throw new IllegalArgumentException("Transferred amount (LKR " + submitted + ") must match the selected outstanding fine total (LKR " + expectedTotal + ")");
        }

        String storedFileName = storeBankSlipSecurely(slipFile);

        FinePayment payment = new FinePayment();
        payment.setPaymentReference(generatePaymentReference("BANK"));
        payment.setMember(member);
        payment.setAmount(expectedTotal);
        payment.setCurrency("LKR");
        payment.setPaymentMethod(PaymentMethod.BANK_TRANSFER);
        // CRITICAL: Bank transfer is NEVER marked paid on upload
        payment.setPaymentStatus(PaymentStatus.PENDING_VERIFICATION);
        payment.setBankName(bankName.trim());
        payment.setBankReference(cleanRef);
        payment.setTransactionDate(transactionDate);
        payment.setNotes(notes != null ? notes.trim() : null);
        payment.setReceiptFilePath(storedFileName);
        for (Fine fine : fines) {
            payment.addAllocation(fine, toMoney(fine.getAmount()));
        }

        FinePayment saved = finePaymentRepository.save(payment);
        logger.info("Bank transfer submitted paymentRef={} memberId={} bankRef={} amount={}",
                saved.getPaymentReference(), authenticatedMemberId, cleanRef, expectedTotal);
        return toPaymentDTO(saved);
    }

    @Transactional(readOnly = true)
    public List<PaymentDTO> getBankTransfersForStaff(String statusFilter) {
        List<FinePayment> payments;
        if (statusFilter != null && !statusFilter.isBlank() && !statusFilter.equalsIgnoreCase("ALL")) {
            PaymentStatus status = PaymentStatus.valueOf(statusFilter.toUpperCase(Locale.ROOT));
            payments = finePaymentRepository.findByPaymentMethodAndPaymentStatusOrderByCreatedAtDesc(
                    PaymentMethod.BANK_TRANSFER, status);
        } else {
            payments = finePaymentRepository.findByPaymentMethodOrderByCreatedAtDesc(PaymentMethod.BANK_TRANSFER);
        }
        return payments.stream().map(this::toPaymentDTO).collect(Collectors.toList());
    }

    @Transactional
    public PaymentDTO approveBankTransfer(Long staffUserId, Long paymentId) {
        User staff = userRepository.findById(staffUserId)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated staff user not found"));
        if (staff.getRole() != Role.STAFF && staff.getRole() != Role.ADMIN) {
            throw new AccessDeniedException("Only authorized staff or administrators can approve bank transfers");
        }

        FinePayment payment = finePaymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found with ID: " + paymentId));

        if (payment.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new IllegalArgumentException("Payment #" + paymentId + " is not a bank transfer request");
        }
        if (payment.getPaymentStatus() != PaymentStatus.PENDING_VERIFICATION) {
            throw new IllegalArgumentException("Only PENDING_VERIFICATION bank transfers can be approved (current status: " + payment.getPaymentStatus() + ")");
        }

        List<Long> fineIds = payment.getAllocations().stream()
                .map(a -> a.getFine().getId())
                .collect(Collectors.toList());
        List<Fine> fines = fineRepository.findAllByIdInForUpdate(fineIds);
        LocalDate today = LocalDate.now();
        for (Fine fine : fines) {
            if (fine.getStatus() == FineStatus.PAID) {
                throw new IllegalArgumentException("Fine #" + fine.getId() + " is already paid");
            }
            fine.setStatus(FineStatus.PAID);
            fine.setPaidDate(today);
            fineRepository.save(fine);
        }

        payment.setPaymentStatus(PaymentStatus.SUCCESS);
        payment.setVerifiedByStaff(staff);
        payment.setVerifiedAt(LocalDateTime.now());
        payment.setReceiptNumber(generateReceiptNumber());

        FinePayment saved = finePaymentRepository.save(payment);

        sendMemberNotification(
                payment.getMember().getId(),
                "Bank Transfer Approved",
                "Your bank transfer of LKR " + signatureService.formatAmount(payment.getAmount())
                        + " (Ref: " + payment.getBankReference() + ") has been verified and approved. Receipt: "
                        + saved.getReceiptNumber(),
                "PAYMENT_APPROVED"
        );

        logger.info("Bank transfer approved paymentId={} staffId={} receipt={}",
                paymentId, staffUserId, saved.getReceiptNumber());
        return toPaymentDTO(saved);
    }

    @Transactional
    public PaymentDTO rejectBankTransfer(Long staffUserId, Long paymentId, String rejectionReason) {
        User staff = userRepository.findById(staffUserId)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated staff user not found"));
        if (staff.getRole() != Role.STAFF && staff.getRole() != Role.ADMIN) {
            throw new AccessDeniedException("Only authorized staff or administrators can reject bank transfers");
        }
        if (rejectionReason == null || rejectionReason.isBlank()) {
            throw new IllegalArgumentException("Rejection reason is required");
        }

        FinePayment payment = finePaymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found with ID: " + paymentId));

        if (payment.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new IllegalArgumentException("Payment #" + paymentId + " is not a bank transfer request");
        }
        if (payment.getPaymentStatus() != PaymentStatus.PENDING_VERIFICATION) {
            throw new IllegalArgumentException("Only PENDING_VERIFICATION bank transfers can be rejected (current status: " + payment.getPaymentStatus() + ")");
        }

        payment.setPaymentStatus(PaymentStatus.REJECTED);
        payment.setRejectionReason(rejectionReason.trim());
        payment.setVerifiedByStaff(staff);
        payment.setVerifiedAt(LocalDateTime.now());

        FinePayment saved = finePaymentRepository.save(payment);

        sendMemberNotification(
                payment.getMember().getId(),
                "Bank Transfer Rejected",
                "Your bank transfer submission (Ref: " + payment.getBankReference()
                        + ") was rejected. Reason: " + rejectionReason.trim()
                        + ". Your fine remains unpaid.",
                "PAYMENT_REJECTED"
        );

        logger.info("Bank transfer rejected paymentId={} staffId={}", paymentId, staffUserId);
        return toPaymentDTO(saved);
    }

    // ── Status, Receipts, Slips & Staff Reporting ────────────────────────────

    @Transactional(readOnly = true)
    public PaymentDTO getPaymentStatus(Long paymentId, Long requesterId, boolean isStaffOrAdmin) {
        FinePayment payment = finePaymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found with ID: " + paymentId));
        enforceAccess(payment, requesterId, isStaffOrAdmin);
        return toPaymentDTO(payment);
    }

    @Transactional(readOnly = true)
    public PaymentReceiptDTO getPaymentReceipt(Long paymentId, Long requesterId, boolean isStaffOrAdmin) {
        FinePayment payment = finePaymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found with ID: " + paymentId));
        enforceAccess(payment, requesterId, isStaffOrAdmin);

        if (payment.getPaymentStatus() != PaymentStatus.SUCCESS || payment.getReceiptNumber() == null) {
            throw new IllegalStateException("Receipt is only available for confirmed successful payments");
        }

        PaymentReceiptDTO receipt = new PaymentReceiptDTO();
        receipt.setLibraryName("Thalahena Public Library");
        receipt.setReceiptNumber(payment.getReceiptNumber());
        receipt.setPaymentReference(payment.getPaymentReference());
        receipt.setMemberName(formatFullName(payment.getMember()));
        receipt.setMemberUsername(payment.getMember().getUsername());
        receipt.setMemberEmail(payment.getMember().getEmail());
        receipt.setFineReferences(payment.getAllocations().stream()
                .map(a -> "Fine #" + a.getFine().getId()
                        + (a.getFine().getTransaction() != null && a.getFine().getTransaction().getBook() != null
                        ? " — " + a.getFine().getTransaction().getBook().getTitle() : "")
                        + " (LKR " + signatureService.formatAmount(a.getAllocatedAmount()) + ")")
                .collect(Collectors.toList()));
        receipt.setAmount(payment.getAmount());
        receipt.setCurrency(payment.getCurrency());
        receipt.setPaymentMethod(payment.getPaymentMethod().name());
        receipt.setPaymentDate(payment.getVerifiedAt() != null ? payment.getVerifiedAt() : payment.getUpdatedAt());
        receipt.setPaymentStatus(payment.getPaymentStatus().name());
        receipt.setVerifiedByStaffName(payment.getVerifiedByStaff() != null ? formatFullName(payment.getVerifiedByStaff()) : null);
        receipt.setGatewayPaymentId(payment.getGatewayPaymentId());
        receipt.setBankReference(payment.getBankReference());
        receipt.setNotes(payment.getNotes());
        return receipt;
    }

    @Transactional(readOnly = true)
    public SlipDownload loadBankSlipFile(Long paymentId, Long requesterId, boolean isStaffOrAdmin) {
        FinePayment payment = finePaymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found with ID: " + paymentId));
        enforceAccess(payment, requesterId, isStaffOrAdmin);

        if (payment.getReceiptFilePath() == null || payment.getReceiptFilePath().isBlank()) {
            throw new IllegalArgumentException("No bank receipt file is attached to this payment");
        }

        Path receiptsDir = getReceiptsDirectory();
        Path filePath = receiptsDir.resolve(payment.getReceiptFilePath()).normalize();
        if (!filePath.startsWith(receiptsDir) || !Files.exists(filePath)) {
            throw new IllegalArgumentException("Bank receipt file not found");
        }

        try {
            Resource resource = new UrlResource(filePath.toUri());
            String contentType = Files.probeContentType(filePath);
            if (contentType == null) {
                contentType = payment.getReceiptFilePath().endsWith(".pdf")
                        ? "application/pdf" : "application/octet-stream";
            }
            return new SlipDownload(resource, contentType, payment.getReceiptFilePath());
        } catch (IOException ex) {
            throw new RuntimeException("Unable to read bank receipt file", ex);
        }
    }

    @Transactional(readOnly = true)
    public List<PaymentDTO> getAllPaymentsForStaff(String methodFilter, String statusFilter, String search) {
        List<FinePayment> payments = finePaymentRepository.findAllByOrderByCreatedAtDesc();
        return payments.stream()
                .filter(p -> methodFilter == null || methodFilter.isBlank() || methodFilter.equalsIgnoreCase("ALL")
                        || p.getPaymentMethod().name().equalsIgnoreCase(methodFilter))
                .filter(p -> statusFilter == null || statusFilter.isBlank() || statusFilter.equalsIgnoreCase("ALL")
                        || p.getPaymentStatus().name().equalsIgnoreCase(statusFilter))
                .filter(p -> {
                    if (search == null || search.isBlank()) return true;
                    String q = search.trim().toLowerCase(Locale.ROOT);
                    return (p.getPaymentReference() != null && p.getPaymentReference().toLowerCase(Locale.ROOT).contains(q))
                            || (p.getReceiptNumber() != null && p.getReceiptNumber().toLowerCase(Locale.ROOT).contains(q))
                            || (p.getBankReference() != null && p.getBankReference().toLowerCase(Locale.ROOT).contains(q))
                            || (p.getGatewayOrderId() != null && p.getGatewayOrderId().toLowerCase(Locale.ROOT).contains(q))
                            || (p.getMember() != null && p.getMember().getUsername().toLowerCase(Locale.ROOT).contains(q))
                            || (p.getMember() != null && formatFullName(p.getMember()).toLowerCase(Locale.ROOT).contains(q));
                })
                .map(this::toPaymentDTO)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public PaymentSummaryStatsDTO getPaymentStats() {
        PaymentSummaryStatsDTO stats = new PaymentSummaryStatsDTO();
        stats.setTotalCollected(orZero(finePaymentRepository.sumAmountByStatus(PaymentStatus.SUCCESS)));
        stats.setOnlinePaymentsTotal(orZero(finePaymentRepository.sumAmountByMethodAndStatus(PaymentMethod.PAYHERE, PaymentStatus.SUCCESS)));
        stats.setCashPaymentsTotal(orZero(finePaymentRepository.sumAmountByMethodAndStatus(PaymentMethod.CASH, PaymentStatus.SUCCESS)));
        stats.setBankTransferApprovedTotal(orZero(finePaymentRepository.sumAmountByMethodAndStatus(PaymentMethod.BANK_TRANSFER, PaymentStatus.SUCCESS)));
        stats.setPendingVerificationCount(finePaymentRepository.countByPaymentMethodAndPaymentStatus(PaymentMethod.BANK_TRANSFER, PaymentStatus.PENDING_VERIFICATION));
        stats.setApprovedPaymentsCount(finePaymentRepository.countByPaymentStatus(PaymentStatus.SUCCESS));
        stats.setRejectedPaymentsCount(finePaymentRepository.countByPaymentStatus(PaymentStatus.REJECTED));
        stats.setBankTransferTotalCount(finePaymentRepository.findByPaymentMethodOrderByCreatedAtDesc(PaymentMethod.BANK_TRANSFER).size());
        return stats;
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private List<Long> normalizeFineIds(List<Long> rawIds) {
        if (rawIds == null || rawIds.isEmpty()) {
            throw new IllegalArgumentException("At least one fine ID must be selected");
        }
        List<Long> unique = rawIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
        if (unique.isEmpty()) {
            throw new IllegalArgumentException("At least one valid fine ID must be selected");
        }
        return unique;
    }

    private List<Fine> lockAndValidateMemberUnpaidFines(Long memberId, List<Long> fineIds) {
        List<Fine> fines = fineRepository.findAllByIdInForUpdate(fineIds);
        if (fines.size() != fineIds.size()) {
            throw new IllegalArgumentException("One or more selected fines were not found");
        }
        for (Fine fine : fines) {
            User owner = fine.getTransaction() != null ? fine.getTransaction().getUser() : null;
            if (owner == null || !owner.getId().equals(memberId)) {
                throw new AccessDeniedException("You are not authorized to pay Fine #" + fine.getId());
            }
            if (fine.getStatus() != FineStatus.UNPAID) {
                throw new IllegalArgumentException("Fine #" + fine.getId() + " is already " + fine.getStatus());
            }
            if (finePaymentRepository.existsByFineIdAndStatusIn(fine.getId(), BLOCKING_STATUSES)) {
                throw new IllegalArgumentException("Fine #" + fine.getId() + " already has a confirmed or pending-verification payment");
            }
        }
        return fines;
    }

    private BigDecimal calculateTrustedTotal(List<Fine> fines) {
        BigDecimal total = fines.stream()
                .map(f -> toMoney(f.getAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        if (total.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Calculated fine total must be greater than zero");
        }
        return total;
    }

    private String storeBankSlipSecurely(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Bank receipt slip file is required");
        }
        if (file.getSize() > MAX_SLIP_SIZE_BYTES) {
            throw new IllegalArgumentException("Bank receipt file size exceeds the 5MB limit");
        }

        String originalName = file.getOriginalFilename();
        if (originalName == null || originalName.isBlank()) {
            throw new IllegalArgumentException("Invalid receipt file name");
        }
        // Prevent path traversal in original filename
        String baseName = Paths.get(originalName).getFileName().toString();
        int dotIdx = baseName.lastIndexOf('.');
        if (dotIdx < 0) {
            throw new IllegalArgumentException("Receipt file must have a valid extension (.jpg, .jpeg, .png, or .pdf)");
        }
        String ext = baseName.substring(dotIdx).toLowerCase(Locale.ROOT);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new IllegalArgumentException("Unsupported receipt file type. Allowed: JPG, PNG, PDF");
        }

        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()
                && !ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Unsupported receipt MIME type: " + contentType);
        }

        try {
            Path receiptsDir = getReceiptsDirectory();
            Files.createDirectories(receiptsDir);
            String safeFileName = "slip_" + UUID.randomUUID().toString().replace("-", "") + ext;
            Path target = receiptsDir.resolve(safeFileName).normalize();
            if (!target.startsWith(receiptsDir)) {
                throw new SecurityException("Unsafe file destination detected");
            }
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return safeFileName;
        } catch (IOException ex) {
            throw new RuntimeException("Failed to store bank receipt file", ex);
        }
    }

    private Path getReceiptsDirectory() {
        return Paths.get(uploadBasePath).toAbsolutePath().normalize().resolve("uploads").resolve("receipts").normalize();
    }

    private void enforceAccess(FinePayment payment, Long requesterId, boolean isStaffOrAdmin) {
        if (!isStaffOrAdmin && (payment.getMember() == null || !payment.getMember().getId().equals(requesterId))) {
            throw new AccessDeniedException("You do not have permission to access this payment record");
        }
    }

    private void sendMemberNotification(Long memberId, String title, String message, String type) {
        try {
            NotificationDTO dto = NotificationDTO.builder()
                    .userId(memberId)
                    .title(title)
                    .message(message)
                    .type(type)
                    .build();
            notificationService.createNotification(dto);
        } catch (Exception ex) {
            logger.warn("Could not create payment notification for memberId={}: {}", memberId, ex.getMessage());
        }
    }

    private String generateOrderId() {
        String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        String rand = UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
        return "TPL-ORD-" + ts + "-" + rand;
    }

    private String generatePaymentReference(String prefix) {
        String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        String rand = UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
        return "TPL-" + prefix + "-" + ts + "-" + rand;
    }

    private String generateReceiptNumber() {
        String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String rand = UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        return "RCP-" + ts + "-" + rand;
    }

    private BigDecimal toMoney(Double value) {
        if (value == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal orZero(BigDecimal val) {
        return val != null ? val.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    private String nonBlankOrDefault(String value, String fallback) {
        return (value != null && !value.isBlank()) ? value.trim() : fallback;
    }

    private String formatFullName(User user) {
        if (user == null) return "";
        String first = user.getFirstName() != null ? user.getFirstName().trim() : "";
        String last = user.getLastName() != null ? user.getLastName().trim() : "";
        String full = (first + " " + last).trim();
        return full.isEmpty() ? user.getUsername() : full;
    }

    private FineDTO toFineDTO(Fine fine) {
        return FineDTO.builder()
                .id(fine.getId())
                .transactionId(fine.getTransaction() != null ? fine.getTransaction().getId() : null)
                .memberName(fine.getTransaction() != null && fine.getTransaction().getUser() != null
                        ? fine.getTransaction().getUser().getUsername() : null)
                .bookTitle(fine.getTransaction() != null && fine.getTransaction().getBook() != null
                        ? fine.getTransaction().getBook().getTitle() : null)
                .issueDate(fine.getTransaction() != null ? fine.getTransaction().getIssueDate() : null)
                .returnDate(fine.getReturnDate())
                .paymentDate(fine.getPaidDate())
                .amount(fine.getAmount())
                .status(fine.getStatus() != null ? fine.getStatus().name() : null)
                .build();
    }

    private PaymentDTO toPaymentDTO(FinePayment p) {
        PaymentDTO dto = new PaymentDTO();
        dto.setPaymentId(p.getId());
        dto.setPaymentReference(p.getPaymentReference());
        dto.setReceiptNumber(p.getReceiptNumber());
        if (p.getMember() != null) {
            dto.setMemberId(p.getMember().getId());
            dto.setMemberName(formatFullName(p.getMember()));
            dto.setMemberUsername(p.getMember().getUsername());
            dto.setMemberEmail(p.getMember().getEmail());
        }
        dto.setFineIds(p.getAllocations().stream().map(a -> a.getFine().getId()).collect(Collectors.toList()));
        dto.setFineDescriptions(p.getAllocations().stream()
                .map(a -> "Fine #" + a.getFine().getId()
                        + (a.getFine().getTransaction() != null && a.getFine().getTransaction().getBook() != null
                        ? " (" + a.getFine().getTransaction().getBook().getTitle() + ")" : ""))
                .collect(Collectors.toList()));
        dto.setAmount(p.getAmount());
        dto.setCurrency(p.getCurrency());
        dto.setPaymentMethod(p.getPaymentMethod().name());
        dto.setPaymentStatus(p.getPaymentStatus().name());
        dto.setGatewayOrderId(p.getGatewayOrderId());
        dto.setGatewayPaymentId(p.getGatewayPaymentId());
        dto.setGatewayStatusCode(p.getGatewayStatusCode());
        dto.setBankName(p.getBankName());
        dto.setBankReference(p.getBankReference());
        dto.setTransactionDate(p.getTransactionDate());
        dto.setHasReceiptSlip(p.getReceiptFilePath() != null && !p.getReceiptFilePath().isBlank());
        dto.setReceiptAvailable(p.getPaymentStatus() == PaymentStatus.SUCCESS && p.getReceiptNumber() != null);
        dto.setNotes(p.getNotes());
        dto.setReceivedByStaffName(p.getReceivedByStaff() != null ? formatFullName(p.getReceivedByStaff()) : null);
        dto.setVerifiedByStaffName(p.getVerifiedByStaff() != null ? formatFullName(p.getVerifiedByStaff()) : null);
        dto.setRejectionReason(p.getRejectionReason());
        dto.setCreatedAt(p.getCreatedAt());
        dto.setUpdatedAt(p.getUpdatedAt());
        dto.setVerifiedAt(p.getVerifiedAt());
        return dto;
    }

    public record SlipDownload(Resource resource, String contentType, String fileName) {}
}
