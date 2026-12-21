package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto;

import java.math.BigDecimal;

public class PaymentSummaryStatsDTO {
    private BigDecimal totalCollected;
    private BigDecimal onlinePaymentsTotal;
    private BigDecimal cashPaymentsTotal;
    private BigDecimal bankTransferApprovedTotal;
    private long pendingVerificationCount;
    private long approvedPaymentsCount;
    private long rejectedPaymentsCount;
    private long bankTransferTotalCount;

    public BigDecimal getTotalCollected() { return totalCollected; }
    public void setTotalCollected(BigDecimal totalCollected) { this.totalCollected = totalCollected; }
    public BigDecimal getOnlinePaymentsTotal() { return onlinePaymentsTotal; }
    public void setOnlinePaymentsTotal(BigDecimal onlinePaymentsTotal) { this.onlinePaymentsTotal = onlinePaymentsTotal; }
    public BigDecimal getCashPaymentsTotal() { return cashPaymentsTotal; }
    public void setCashPaymentsTotal(BigDecimal cashPaymentsTotal) { this.cashPaymentsTotal = cashPaymentsTotal; }
    public BigDecimal getBankTransferApprovedTotal() { return bankTransferApprovedTotal; }
    public void setBankTransferApprovedTotal(BigDecimal bankTransferApprovedTotal) { this.bankTransferApprovedTotal = bankTransferApprovedTotal; }
    public long getPendingVerificationCount() { return pendingVerificationCount; }
    public void setPendingVerificationCount(long pendingVerificationCount) { this.pendingVerificationCount = pendingVerificationCount; }
    public long getApprovedPaymentsCount() { return approvedPaymentsCount; }
    public void setApprovedPaymentsCount(long approvedPaymentsCount) { this.approvedPaymentsCount = approvedPaymentsCount; }
    public long getRejectedPaymentsCount() { return rejectedPaymentsCount; }
    public void setRejectedPaymentsCount(long rejectedPaymentsCount) { this.rejectedPaymentsCount = rejectedPaymentsCount; }
    public long getBankTransferTotalCount() { return bankTransferTotalCount; }
    public void setBankTransferTotalCount(long bankTransferTotalCount) { this.bankTransferTotalCount = bankTransferTotalCount; }
}
