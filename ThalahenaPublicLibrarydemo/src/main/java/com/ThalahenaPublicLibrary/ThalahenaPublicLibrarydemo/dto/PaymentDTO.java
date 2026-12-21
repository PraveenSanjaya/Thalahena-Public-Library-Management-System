package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Payment details DTO returned to Member and Staff UIs.
 * Never includes merchant secrets or sensitive card/banking credentials.
 */
public class PaymentDTO {
    private Long paymentId;
    private String paymentReference;
    private String receiptNumber;
    private Long memberId;
    private String memberName;
    private String memberUsername;
    private String memberEmail;
    private List<Long> fineIds;
    private List<String> fineDescriptions;
    private BigDecimal amount;
    private String currency;
    private String paymentMethod;
    private String paymentStatus;
    private String gatewayOrderId;
    private String gatewayPaymentId;
    private String gatewayStatusCode;
    private String bankName;
    private String bankReference;
    private LocalDate transactionDate;
    private boolean hasReceiptSlip;
    private boolean receiptAvailable;
    private String notes;
    private String receivedByStaffName;
    private String verifiedByStaffName;
    private String rejectionReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private LocalDateTime verifiedAt;

    public Long getPaymentId() { return paymentId; }
    public void setPaymentId(Long paymentId) { this.paymentId = paymentId; }
    public String getPaymentReference() { return paymentReference; }
    public void setPaymentReference(String paymentReference) { this.paymentReference = paymentReference; }
    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String receiptNumber) { this.receiptNumber = receiptNumber; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getMemberName() { return memberName; }
    public void setMemberName(String memberName) { this.memberName = memberName; }
    public String getMemberUsername() { return memberUsername; }
    public void setMemberUsername(String memberUsername) { this.memberUsername = memberUsername; }
    public String getMemberEmail() { return memberEmail; }
    public void setMemberEmail(String memberEmail) { this.memberEmail = memberEmail; }
    public List<Long> getFineIds() { return fineIds; }
    public void setFineIds(List<Long> fineIds) { this.fineIds = fineIds; }
    public List<String> getFineDescriptions() { return fineDescriptions; }
    public void setFineDescriptions(List<String> fineDescriptions) { this.fineDescriptions = fineDescriptions; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public String getGatewayOrderId() { return gatewayOrderId; }
    public void setGatewayOrderId(String gatewayOrderId) { this.gatewayOrderId = gatewayOrderId; }
    public String getGatewayPaymentId() { return gatewayPaymentId; }
    public void setGatewayPaymentId(String gatewayPaymentId) { this.gatewayPaymentId = gatewayPaymentId; }
    public String getGatewayStatusCode() { return gatewayStatusCode; }
    public void setGatewayStatusCode(String gatewayStatusCode) { this.gatewayStatusCode = gatewayStatusCode; }
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public String getBankReference() { return bankReference; }
    public void setBankReference(String bankReference) { this.bankReference = bankReference; }
    public LocalDate getTransactionDate() { return transactionDate; }
    public void setTransactionDate(LocalDate transactionDate) { this.transactionDate = transactionDate; }
    public boolean isHasReceiptSlip() { return hasReceiptSlip; }
    public void setHasReceiptSlip(boolean hasReceiptSlip) { this.hasReceiptSlip = hasReceiptSlip; }
    public boolean isReceiptAvailable() { return receiptAvailable; }
    public void setReceiptAvailable(boolean receiptAvailable) { this.receiptAvailable = receiptAvailable; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getReceivedByStaffName() { return receivedByStaffName; }
    public void setReceivedByStaffName(String receivedByStaffName) { this.receivedByStaffName = receivedByStaffName; }
    public String getVerifiedByStaffName() { return verifiedByStaffName; }
    public void setVerifiedByStaffName(String verifiedByStaffName) { this.verifiedByStaffName = verifiedByStaffName; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public LocalDateTime getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(LocalDateTime verifiedAt) { this.verifiedAt = verifiedAt; }
}
