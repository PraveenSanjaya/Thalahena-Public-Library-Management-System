package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

/**
 * Implements the official PayHere Checkout API hash generation and notify md5sig verification.
 * Reference: https://support.payhere.lk/api-%26-mobile-sdk/checkout-api
 */
@Service
public class PayHereSignatureService {

    public String formatAmount(BigDecimal amount) {
        if (amount == null) {
            throw new IllegalArgumentException("Amount is required");
        }
        return String.format(Locale.US, "%.2f", amount.setScale(2, RoundingMode.HALF_UP));
    }

    public String md5Upper(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(32);
            for (byte b : digest) {
                sb.append(String.format("%02X", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("MD5 algorithm not available", e);
        }
    }

    /**
     * hash = to_upper_case(md5(merchant_id + order_id + amount_formatted + currency + to_upper_case(md5(merchant_secret))))
     */
    public String generateCheckoutHash(String merchantId, String orderId, BigDecimal amount, String currency, String merchantSecret) {
        String amountFormatted = formatAmount(amount);
        String secretHash = md5Upper(merchantSecret);
        return md5Upper(merchantId + orderId + amountFormatted + currency + secretHash);
    }

    /**
     * local_md5sig = strtoupper(md5(merchant_id + order_id + payhere_amount + payhere_currency + status_code + strtoupper(md5(merchant_secret))))
     */
    public String computeNotifySignature(String merchantId, String orderId, String payhereAmount,
                                         String payhereCurrency, String statusCode, String merchantSecret) {
        String secretHash = md5Upper(merchantSecret);
        return md5Upper(merchantId + orderId + payhereAmount + payhereCurrency + statusCode + secretHash);
    }

    public boolean verifyNotifySignature(String merchantId, String orderId, String payhereAmount,
                                         String payhereCurrency, String statusCode, String merchantSecret,
                                         String receivedMd5Sig) {
        if (merchantId == null || orderId == null || payhereAmount == null
                || payhereCurrency == null || statusCode == null
                || merchantSecret == null || merchantSecret.isBlank()
                || receivedMd5Sig == null || receivedMd5Sig.isBlank()) {
            return false;
        }
        String expected = computeNotifySignature(merchantId, orderId, payhereAmount, payhereCurrency, statusCode, merchantSecret);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                receivedMd5Sig.trim().toUpperCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
    }
}
