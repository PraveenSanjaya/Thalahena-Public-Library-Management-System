package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class PayHereSignatureServiceTest {

    private PayHereSignatureService signatureService;

    @BeforeEach
    void setUp() {
        signatureService = new PayHereSignatureService();
    }

    @Test
    void formatAmount_formatsTwoDecimalPlaces() {
        assertEquals("150.00", signatureService.formatAmount(new BigDecimal("150")));
        assertEquals("75.50", signatureService.formatAmount(new BigDecimal("75.5")));
        assertEquals("1234.57", signatureService.formatAmount(new BigDecimal("1234.567")));
    }

    @Test
    void generateCheckoutHash_matchesOfficialPayHereFormula() {
        String merchantId = "1211149";
        String orderId = "TPL-ORD-20260101-001";
        BigDecimal amount = new BigDecimal("250.00");
        String currency = "LKR";
        String secret = "TEST_SECRET_123";

        String hash = signatureService.generateCheckoutHash(merchantId, orderId, amount, currency, secret);
        String expected = signatureService.md5Upper(
                merchantId + orderId + "250.00" + currency + signatureService.md5Upper(secret)
        );

        assertEquals(32, hash.length());
        assertEquals(expected, hash);
    }

    @Test
    void verifyNotifySignature_acceptsValidAndRejectsTampered() {
        String merchantId = "1211149";
        String orderId = "TPL-ORD-1";
        String amount = "100.00";
        String currency = "LKR";
        String statusCode = "2";
        String secret = "TEST_SECRET_123";

        String validSig = signatureService.computeNotifySignature(
                merchantId, orderId, amount, currency, statusCode, secret
        );

        assertTrue(signatureService.verifyNotifySignature(merchantId, orderId, amount, currency, statusCode, secret, validSig));
        assertFalse(signatureService.verifyNotifySignature(merchantId, orderId, "99.00", currency, statusCode, secret, validSig));
        assertFalse(signatureService.verifyNotifySignature(merchantId, orderId, amount, "USD", statusCode, secret, validSig));
        assertFalse(signatureService.verifyNotifySignature(merchantId, orderId, amount, currency, "-2", secret, validSig));
        assertFalse(signatureService.verifyNotifySignature("9999999", orderId, amount, currency, statusCode, secret, validSig));
        assertFalse(signatureService.verifyNotifySignature(merchantId, orderId, amount, currency, statusCode, secret, "INVALID_SIG"));
    }
}
