package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.controller;

import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.*;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.repository.*;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.security.JwtUtils;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.security.UserDetailsImpl;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.service.PayHereSignatureService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FinePaymentIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private AuthorRepository authorRepository;
    @Autowired private BookRepository bookRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private FineRepository fineRepository;
    @Autowired private FinePaymentRepository finePaymentRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtils jwtUtils;
    @Autowired private PayHereSignatureService signatureService;

    @Value("${payhere.merchant-id}") private String merchantId;
    @Value("${payhere.merchant-secret}") private String merchantSecret;

    private User member1;
    private User member2;
    private User staff;
    private Fine member1Fine;
    private Fine member2Fine;
    private String member1Token;
    private String member2Token;
    private String staffToken;

    @BeforeEach
    void setUp() {
        finePaymentRepository.deleteAll();
        notificationRepository.deleteAll();
        fineRepository.deleteAll();
        transactionRepository.deleteAll();
        bookRepository.deleteAll();
        authorRepository.deleteAll();
        userRepository.deleteAll();

        member1 = userRepository.save(User.builder()
                .username("pay_member1").email("pay_member1@test.com")
                .firstName("Kasun").lastName("Perera")
                .password(passwordEncoder.encode("pass1234"))
                .role(Role.MEMBER).isActive(true).build());

        member2 = userRepository.save(User.builder()
                .username("pay_member2").email("pay_member2@test.com")
                .firstName("Nimal").lastName("Silva")
                .password(passwordEncoder.encode("pass1234"))
                .role(Role.MEMBER).isActive(true).build());

        staff = userRepository.save(User.builder()
                .username("pay_staff1").email("pay_staff1@test.com")
                .firstName("Saman").lastName("Librarian")
                .password(passwordEncoder.encode("pass1234"))
                .role(Role.STAFF).isActive(true).build());

        Author author = authorRepository.save(Author.builder().name("Test Author").build());
        Book book = bookRepository.save(Book.builder()
                .title("Clean Code").isbn("978-0132350884")
                .category("000 - Generalities").deweyCode("005.1").author(author)
                .totalCopies(5).availableCopies(5).build());

        Transaction tx1 = transactionRepository.save(Transaction.builder()
                .user(member1).book(book)
                .issueDate(LocalDate.now().minusDays(20))
                .dueDate(LocalDate.now().minusDays(6))
                .returnDate(LocalDate.now())
                .status(TransactionStatus.RETURNED).build());

        Transaction tx2 = transactionRepository.save(Transaction.builder()
                .user(member2).book(book)
                .issueDate(LocalDate.now().minusDays(18))
                .dueDate(LocalDate.now().minusDays(4))
                .returnDate(LocalDate.now())
                .status(TransactionStatus.RETURNED).build());

        member1Fine = fineRepository.save(Fine.builder()
                .transaction(tx1).amount(150.00)
                .returnDate(LocalDate.now()).status(FineStatus.UNPAID).build());

        member2Fine = fineRepository.save(Fine.builder()
                .transaction(tx2).amount(80.00)
                .returnDate(LocalDate.now()).status(FineStatus.UNPAID).build());

        member1Token = generateToken(member1);
        member2Token = generateToken(member2);
        staffToken = generateToken(staff);
    }

    private String generateToken(User user) {
        UserDetailsImpl details = UserDetailsImpl.build(user);
        UsernamePasswordAuthenticationToken auth =
                new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities());
        return jwtUtils.generateJwtToken(auth);
    }

    // ── PayHere Tests ────────────────────────────────────────────────────────

    @Test
    void payHereInitiateAndVerifiedCallback_marksFinePaidAndIsIdempotent() throws Exception {
        MvcResult initRes = mockMvc.perform(post("/api/payments/payhere/initiate")
                        .header("Authorization", "Bearer " + member1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineIds\":[" + member1Fine.getId() + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.merchantId").value(merchantId))
                .andExpect(jsonPath("$.amount").value("150.00"))
                .andExpect(jsonPath("$.currency").value("LKR"))
                .andExpect(jsonPath("$.hash").isNotEmpty())
                .andReturn();

        String initBody = initRes.getResponse().getContentAsString();
        assertFalse(initBody.contains(merchantSecret), "Merchant secret must NEVER be exposed in response");

        JsonNode json = objectMapper.readTree(initBody);
        String orderId = json.get("orderId").asText();
        long paymentId = json.get("paymentId").asLong();

        // Fine must still be UNPAID before verified server callback
        assertEquals(FineStatus.UNPAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());

        // Receipt must not be available while PENDING
        mockMvc.perform(get("/api/payments/" + paymentId + "/receipt")
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isBadRequest());

        String validSig = signatureService.computeNotifySignature(
                merchantId, orderId, "150.00", "LKR", "2", merchantSecret
        );

        // Verified PayHere notify callback (status_code = 2)
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId)
                        .param("order_id", orderId)
                        .param("payment_id", "PH-99887766")
                        .param("payhere_amount", "150.00")
                        .param("payhere_currency", "LKR")
                        .param("status_code", "2")
                        .param("md5sig", validSig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("SUCCESS"))
                .andExpect(jsonPath("$.receiptNumber").isNotEmpty());

        assertEquals(FineStatus.PAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());

        // Duplicate callback must be idempotent (no duplicate payments)
        long paymentCountBefore = finePaymentRepository.count();
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId)
                        .param("order_id", orderId)
                        .param("payment_id", "PH-99887766")
                        .param("payhere_amount", "150.00")
                        .param("payhere_currency", "LKR")
                        .param("status_code", "2")
                        .param("md5sig", validSig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("SUCCESS"));
        assertEquals(paymentCountBefore, finePaymentRepository.count());

        // Receipt is now available to owner, but forbidden to another member (IDOR check)
        mockMvc.perform(get("/api/payments/" + paymentId + "/receipt")
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.libraryName").value("Thalahena Public Library"))
                .andExpect(jsonPath("$.paymentStatus").value("SUCCESS"));

        mockMvc.perform(get("/api/payments/" + paymentId + "/receipt")
                        .header("Authorization", "Bearer " + member2Token))
                .andExpect(status().isForbidden());
    }

    @Test
    void payHereNotify_rejectsInvalidSignatureMerchantAmountCurrencyAndUnknownOrder() throws Exception {
        MvcResult initRes = mockMvc.perform(post("/api/payments/payhere/initiate")
                        .header("Authorization", "Bearer " + member1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineIds\":[" + member1Fine.getId() + "]}"))
                .andExpect(status().isOk())
                .andReturn();
        String orderId = objectMapper.readTree(initRes.getResponse().getContentAsString()).get("orderId").asText();

        // 1. Invalid signature -> 403
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId).param("order_id", orderId)
                        .param("payhere_amount", "150.00").param("payhere_currency", "LKR")
                        .param("status_code", "2").param("md5sig", "BADSIGNATURE"))
                .andExpect(status().isForbidden());

        // 2. Wrong merchant_id -> 403
        String badMerchSig = signatureService.computeNotifySignature("0000000", orderId, "150.00", "LKR", "2", merchantSecret);
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", "0000000").param("order_id", orderId)
                        .param("payhere_amount", "150.00").param("payhere_currency", "LKR")
                        .param("status_code", "2").param("md5sig", badMerchSig))
                .andExpect(status().isForbidden());

        // 3. Wrong amount -> 400
        String wrongAmtSig = signatureService.computeNotifySignature(merchantId, orderId, "10.00", "LKR", "2", merchantSecret);
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId).param("order_id", orderId)
                        .param("payhere_amount", "10.00").param("payhere_currency", "LKR")
                        .param("status_code", "2").param("md5sig", wrongAmtSig))
                .andExpect(status().isBadRequest());

        // 4. Invalid currency -> 400
        String wrongCurSig = signatureService.computeNotifySignature(merchantId, orderId, "150.00", "USD", "2", merchantSecret);
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId).param("order_id", orderId)
                        .param("payhere_amount", "150.00").param("payhere_currency", "USD")
                        .param("status_code", "2").param("md5sig", wrongCurSig))
                .andExpect(status().isBadRequest());

        // 5. Unknown order ID -> 400
        String unknownOrderSig = signatureService.computeNotifySignature(merchantId, "UNKNOWN-ORDER", "150.00", "LKR", "2", merchantSecret);
        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId).param("order_id", "UNKNOWN-ORDER")
                        .param("payhere_amount", "150.00").param("payhere_currency", "LKR")
                        .param("status_code", "2").param("md5sig", unknownOrderSig))
                .andExpect(status().isBadRequest());

        // Fine remains UNPAID after all invalid attempts
        assertEquals(FineStatus.UNPAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());
    }

    @Test
    void payHereNotify_handlesFailedAndCancelledAndOwnershipCheck() throws Exception {
        // Member 1 cannot pay Member 2's fine
        mockMvc.perform(post("/api/payments/payhere/initiate")
                        .header("Authorization", "Bearer " + member1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineIds\":[" + member2Fine.getId() + "]}"))
                .andExpect(status().isForbidden());

        // Failed callback (-2)
        MvcResult init1 = mockMvc.perform(post("/api/payments/payhere/initiate")
                        .header("Authorization", "Bearer " + member1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineIds\":[" + member1Fine.getId() + "]}"))
                .andExpect(status().isOk()).andReturn();
        String order1 = objectMapper.readTree(init1.getResponse().getContentAsString()).get("orderId").asText();
        String failSig = signatureService.computeNotifySignature(merchantId, order1, "150.00", "LKR", "-2", merchantSecret);

        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId).param("order_id", order1)
                        .param("payhere_amount", "150.00").param("payhere_currency", "LKR")
                        .param("status_code", "-2").param("md5sig", failSig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("FAILED"));

        // Cancelled callback (-1)
        MvcResult init2 = mockMvc.perform(post("/api/payments/payhere/initiate")
                        .header("Authorization", "Bearer " + member2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineIds\":[" + member2Fine.getId() + "]}"))
                .andExpect(status().isOk()).andReturn();
        String order2 = objectMapper.readTree(init2.getResponse().getContentAsString()).get("orderId").asText();
        String cancelSig = signatureService.computeNotifySignature(merchantId, order2, "80.00", "LKR", "-1", merchantSecret);

        mockMvc.perform(post("/api/payments/payhere/notify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("merchant_id", merchantId).param("order_id", order2)
                        .param("payhere_amount", "80.00").param("payhere_currency", "LKR")
                        .param("status_code", "-1").param("md5sig", cancelSig))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("CANCELLED"));

        assertEquals(FineStatus.UNPAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());
        assertEquals(FineStatus.UNPAID, fineRepository.findById(member2Fine.getId()).orElseThrow().getStatus());
    }

    // ── Cash Payment Tests ───────────────────────────────────────────────────

    @Test
    void cashPayment_authorizedStaffSucceedsAndPreventsUnauthorizedDuplicateAndInvalidAmount() throws Exception {
        // Unauthorized member attempt -> 403
        mockMvc.perform(post("/api/staff/payments/cash")
                        .header("Authorization", "Bearer " + member1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineId\":" + member1Fine.getId() + ",\"amountReceived\":150.00}"))
                .andExpect(status().isForbidden());

        // Overpayment -> 400
        mockMvc.perform(post("/api/staff/payments/cash")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineId\":" + member1Fine.getId() + ",\"amountReceived\":200.00}"))
                .andExpect(status().isBadRequest());

        // Valid staff cash payment -> 201
        mockMvc.perform(post("/api/staff/payments/cash")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineId\":" + member1Fine.getId() + ",\"amountReceived\":150.00,\"notes\":\"Paid in cash\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.paymentMethod").value("CASH"))
                .andExpect(jsonPath("$.paymentStatus").value("SUCCESS"))
                .andExpect(jsonPath("$.receiptNumber").isNotEmpty());

        assertEquals(FineStatus.PAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());

        // Duplicate / already-paid fine -> 400
        mockMvc.perform(post("/api/staff/payments/cash")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fineId\":" + member1Fine.getId() + ",\"amountReceived\":150.00}"))
                .andExpect(status().isBadRequest());
    }

    // ── Bank Transfer Tests ──────────────────────────────────────────────────

    @Test
    void bankTransfer_validatesFileTypeSizeDuplicateRefAndApprovalRejectionWorkflows() throws Exception {
        MockMultipartFile validPng = new MockMultipartFile(
                "receipt", "bank_slip.png", "image/png", new byte[]{1, 2, 3, 4});
        MockMultipartFile invalidExe = new MockMultipartFile(
                "receipt", "malware.exe", "application/octet-stream", new byte[]{1, 2, 3});
        MockMultipartFile oversizedPdf = new MockMultipartFile(
                "receipt", "huge.pdf", "application/pdf", new byte[5 * 1024 * 1024 + 10]);

        // Invalid file type -> 400
        mockMvc.perform(multipart("/api/payments/bank-transfer/submit")
                        .file(invalidExe)
                        .param("fineIds", String.valueOf(member1Fine.getId()))
                        .param("amount", "150.00").param("bankName", "BOC")
                        .param("bankReference", "REF-EXE-1")
                        .param("transactionDate", LocalDate.now().toString())
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isBadRequest());

        // Oversized file -> 400
        mockMvc.perform(multipart("/api/payments/bank-transfer/submit")
                        .file(oversizedPdf)
                        .param("fineIds", String.valueOf(member1Fine.getId()))
                        .param("amount", "150.00").param("bankName", "BOC")
                        .param("bankReference", "REF-BIG-1")
                        .param("transactionDate", LocalDate.now().toString())
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isBadRequest());

        // Missing bank reference -> 400
        mockMvc.perform(multipart("/api/payments/bank-transfer/submit")
                        .file(validPng)
                        .param("fineIds", String.valueOf(member1Fine.getId()))
                        .param("amount", "150.00").param("bankName", "BOC")
                        .param("bankReference", "   ")
                        .param("transactionDate", LocalDate.now().toString())
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isBadRequest());

        // Valid bank transfer submission -> 201, PENDING_VERIFICATION, fine stays UNPAID!
        MvcResult submitRes = mockMvc.perform(multipart("/api/payments/bank-transfer/submit")
                        .file(validPng)
                        .param("fineIds", String.valueOf(member1Fine.getId()))
                        .param("amount", "150.00").param("bankName", "BOC")
                        .param("bankReference", "BOC-TXN-2026-001")
                        .param("transactionDate", LocalDate.now().toString())
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.paymentStatus").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.receiptAvailable").value(false))
                .andReturn();

        long bankPaymentId = objectMapper.readTree(submitRes.getResponse().getContentAsString()).get("paymentId").asLong();
        assertEquals(FineStatus.UNPAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());

        // Duplicate bank reference -> 400
        mockMvc.perform(multipart("/api/payments/bank-transfer/submit")
                        .file(validPng)
                        .param("fineIds", String.valueOf(member2Fine.getId()))
                        .param("amount", "80.00").param("bankName", "BOC")
                        .param("bankReference", "BOC-TXN-2026-001")
                        .param("transactionDate", LocalDate.now().toString())
                        .header("Authorization", "Bearer " + member2Token))
                .andExpect(status().isBadRequest());

        // Member cannot approve own transfer -> 403
        mockMvc.perform(put("/api/staff/payments/bank-transfers/" + bankPaymentId + "/approve")
                        .header("Authorization", "Bearer " + member1Token))
                .andExpect(status().isForbidden());

        // Staff approves -> 200, SUCCESS, receipt generated, fine becomes PAID
        mockMvc.perform(put("/api/staff/payments/bank-transfers/" + bankPaymentId + "/approve")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("SUCCESS"))
                .andExpect(jsonPath("$.receiptNumber").isNotEmpty());
        assertEquals(FineStatus.PAID, fineRepository.findById(member1Fine.getId()).orElseThrow().getStatus());

        // Rejection flow on member2Fine
        MvcResult submit2 = mockMvc.perform(multipart("/api/payments/bank-transfer/submit")
                        .file(validPng)
                        .param("fineIds", String.valueOf(member2Fine.getId()))
                        .param("amount", "80.00").param("bankName", "Sampath")
                        .param("bankReference", "SAMP-TXN-2026-002")
                        .param("transactionDate", LocalDate.now().toString())
                        .header("Authorization", "Bearer " + member2Token))
                .andExpect(status().isCreated()).andReturn();
        long bankPayment2Id = objectMapper.readTree(submit2.getResponse().getContentAsString()).get("paymentId").asLong();

        mockMvc.perform(put("/api/staff/payments/bank-transfers/" + bankPayment2Id + "/reject")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rejectionReason\":\"Slip image is unreadable\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("Slip image is unreadable"));

        assertEquals(FineStatus.UNPAID, fineRepository.findById(member2Fine.getId()).orElseThrow().getStatus());
    }
}
