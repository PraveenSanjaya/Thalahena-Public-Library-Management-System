package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.controller;

import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto.*;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.security.UserDetailsImpl;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.service.FinePaymentService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * REST Controller for Fine Payment Management across PayHere, Cash, and Bank Transfer.
 * Derives authenticated user identity exclusively from Spring SecurityContext (never trusts user-supplied memberId).
 */
@RestController
@RequestMapping("/api")
public class PaymentController {

    @Autowired
    private FinePaymentService paymentService;

    // ── Member Endpoints ─────────────────────────────────────────────────────

    @GetMapping("/member/fines")
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<MemberFinesOverviewDTO> getMemberFines(Authentication authentication) {
        UserDetailsImpl user = getPrincipal(authentication);
        return ResponseEntity.ok(paymentService.getMemberFinesOverview(user.getId()));
    }

    @GetMapping("/member/payments")
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<List<PaymentDTO>> getMemberPayments(Authentication authentication) {
        UserDetailsImpl user = getPrincipal(authentication);
        return ResponseEntity.ok(paymentService.getMemberPayments(user.getId()));
    }

    // ── PayHere Online Payment Endpoints ─────────────────────────────────────

    @PostMapping("/payments/payhere/initiate")
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<?> initiatePayHere(
            @RequestBody PayHereInitiateRequest request,
            Authentication authentication) {
        try {
            UserDetailsImpl user = getPrincipal(authentication);
            List<Long> fineIds = new ArrayList<>();
            if (request.getFineIds() != null && !request.getFineIds().isEmpty()) {
                fineIds.addAll(request.getFineIds());
            } else if (request.getFineId() != null) {
                fineIds.add(request.getFineId());
            }
            PayHereInitiateResponse resp = paymentService.initiatePayHerePayment(user.getId(), fineIds);
            return ResponseEntity.ok(resp);
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(new MessageResponse(ex.getMessage()));
        }
    }

    /**
     * Public server-to-server PayHere notify webhook.
     * Authenticated strictly by verifying merchant_id, order_id, amount, currency, and md5sig.
     */
    @PostMapping(value = "/payments/payhere/notify", consumes = {MediaType.APPLICATION_FORM_URLENCODED_VALUE, MediaType.ALL_VALUE})
    public ResponseEntity<?> handlePayHereNotify(@RequestParam Map<String, String> params) {
        try {
            PaymentDTO updated = paymentService.handlePayHereNotification(params);
            return ResponseEntity.ok(updated);
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        }
    }

    // ── Payment Status, Receipt & Slip Download ──────────────────────────────

    @GetMapping("/payments/{paymentId}/status")
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<?> getPaymentStatus(@PathVariable Long paymentId, Authentication authentication) {
        try {
            UserDetailsImpl user = getPrincipal(authentication);
            return ResponseEntity.ok(paymentService.getPaymentStatus(paymentId, user.getId(), isStaffOrAdmin(authentication)));
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new MessageResponse(ex.getMessage()));
        }
    }

    @GetMapping("/payments/{paymentId}/receipt")
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<?> getPaymentReceipt(@PathVariable Long paymentId, Authentication authentication) {
        try {
            UserDetailsImpl user = getPrincipal(authentication);
            return ResponseEntity.ok(paymentService.getPaymentReceipt(paymentId, user.getId(), isStaffOrAdmin(authentication)));
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalStateException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new MessageResponse(ex.getMessage()));
        }
    }

    @GetMapping("/payments/{paymentId}/slip")
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<?> downloadBankSlip(@PathVariable Long paymentId, Authentication authentication) {
        try {
            UserDetailsImpl user = getPrincipal(authentication);
            FinePaymentService.SlipDownload slip = paymentService.loadBankSlipFile(paymentId, user.getId(), isStaffOrAdmin(authentication));
            Resource resource = slip.resource();
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(slip.contentType()))
                    .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + slip.fileName() + "\"")
                    .body(resource);
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new MessageResponse(ex.getMessage()));
        }
    }

    // ── Bank Transfer Submission (Member) ────────────────────────────────────

    @PostMapping(value = "/payments/bank-transfer/submit", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('MEMBER', 'STAFF', 'ADMIN')")
    public ResponseEntity<?> submitBankTransfer(
            @RequestParam("fineIds") List<Long> fineIds,
            @RequestParam("amount") BigDecimal amount,
            @RequestParam("bankName") String bankName,
            @RequestParam("bankReference") String bankReference,
            @RequestParam("transactionDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate transactionDate,
            @RequestParam(value = "notes", required = false) String notes,
            @RequestPart("receipt") MultipartFile receipt,
            Authentication authentication) {
        try {
            UserDetailsImpl user = getPrincipal(authentication);
            PaymentDTO submitted = paymentService.submitBankTransfer(
                    user.getId(), fineIds, amount, bankName, bankReference, transactionDate, notes, receipt
            );
            return ResponseEntity.status(HttpStatus.CREATED).body(submitted);
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        }
    }

    // ── Staff / Admin Payment Management Endpoints ───────────────────────────

    @GetMapping("/staff/payments")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    public ResponseEntity<List<PaymentDTO>> getAllPaymentsForStaff(
            @RequestParam(required = false, defaultValue = "ALL") String method,
            @RequestParam(required = false, defaultValue = "ALL") String status,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(paymentService.getAllPaymentsForStaff(method, status, search));
    }

    @GetMapping("/staff/payments/stats")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    public ResponseEntity<PaymentSummaryStatsDTO> getPaymentStats() {
        return ResponseEntity.ok(paymentService.getPaymentStats());
    }

    @GetMapping("/staff/payments/bank-transfers")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    public ResponseEntity<List<PaymentDTO>> getBankTransfers(
            @RequestParam(required = false, defaultValue = "ALL") String status) {
        return ResponseEntity.ok(paymentService.getBankTransfersForStaff(status));
    }

    @PutMapping("/staff/payments/bank-transfers/{id}/approve")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    public ResponseEntity<?> approveBankTransfer(@PathVariable Long id, Authentication authentication) {
        try {
            UserDetailsImpl staff = getPrincipal(authentication);
            return ResponseEntity.ok(paymentService.approveBankTransfer(staff.getId(), id));
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        }
    }

    @PutMapping("/staff/payments/bank-transfers/{id}/reject")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    public ResponseEntity<?> rejectBankTransfer(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            Authentication authentication) {
        try {
            UserDetailsImpl staff = getPrincipal(authentication);
            String reason = body != null ? body.get("rejectionReason") : null;
            return ResponseEntity.ok(paymentService.rejectBankTransfer(staff.getId(), id, reason));
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        }
    }

    @PostMapping("/staff/payments/cash")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    public ResponseEntity<?> recordCashPayment(
            @RequestBody CashPaymentRequest request,
            Authentication authentication) {
        try {
            UserDetailsImpl staff = getPrincipal(authentication);
            PaymentDTO payment = paymentService.recordCashPayment(staff.getId(), request);
            return ResponseEntity.status(HttpStatus.CREATED).body(payment);
        } catch (AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new MessageResponse(ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new MessageResponse(ex.getMessage()));
        }
    }

    private UserDetailsImpl getPrincipal(Authentication authentication) {
        return (UserDetailsImpl) authentication.getPrincipal();
    }

    private boolean isStaffOrAdmin(Authentication authentication) {
        if (authentication == null) return false;
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(a -> a.equals("ROLE_STAFF") || a.equals("ROLE_ADMIN"));
    }
}
