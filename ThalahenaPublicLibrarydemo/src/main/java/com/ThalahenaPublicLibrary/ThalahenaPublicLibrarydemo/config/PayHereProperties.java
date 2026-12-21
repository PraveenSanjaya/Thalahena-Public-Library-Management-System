package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * PayHere Checkout API & Library Bank Account Configuration.
 * Merchant Secret is loaded ONLY on the backend from environment variables and NEVER serialized to clients.
 */
@Component
@ConfigurationProperties(prefix = "payhere")
public class PayHereProperties {

    private String merchantId = "";
    private String merchantSecret = "";
    private boolean sandbox = true;
    private String currency = "LKR";
    private String returnUrl = "http://localhost:5173/member/fines?payment=return";
    private String cancelUrl = "http://localhost:5173/member/fines?payment=cancel";
    private String notifyUrl = "http://localhost:8081/api/payments/payhere/notify";

    public String getCheckoutUrl() {
        return sandbox
                ? "https://sandbox.payhere.lk/pay/checkout"
                : "https://www.payhere.lk/pay/checkout";
    }

    public boolean isConfigured() {
        return merchantId != null && !merchantId.isBlank()
                && merchantSecret != null && !merchantSecret.isBlank();
    }

    public String getMerchantId() { return merchantId; }
    public void setMerchantId(String merchantId) { this.merchantId = merchantId; }
    public String getMerchantSecret() { return merchantSecret; }
    public void setMerchantSecret(String merchantSecret) { this.merchantSecret = merchantSecret; }
    public boolean isSandbox() { return sandbox; }
    public void setSandbox(boolean sandbox) { this.sandbox = sandbox; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getReturnUrl() { return returnUrl; }
    public void setReturnUrl(String returnUrl) { this.returnUrl = returnUrl; }
    public String getCancelUrl() { return cancelUrl; }
    public void setCancelUrl(String cancelUrl) { this.cancelUrl = cancelUrl; }
    public String getNotifyUrl() { return notifyUrl; }
    public void setNotifyUrl(String notifyUrl) { this.notifyUrl = notifyUrl; }
}
