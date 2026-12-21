package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public class MemberFinesOverviewDTO {
    private List<FineDTO> fines;
    private long outstandingFinesCount;
    private long paidFinesCount;
    private long pendingPaymentsCount;
    private BigDecimal totalOutstandingAmount;
    private boolean payHereConfigured;
    private boolean payHereSandbox;
    private Map<String, String> bankAccountInfo;

    public List<FineDTO> getFines() { return fines; }
    public void setFines(List<FineDTO> fines) { this.fines = fines; }
    public long getOutstandingFinesCount() { return outstandingFinesCount; }
    public void setOutstandingFinesCount(long outstandingFinesCount) { this.outstandingFinesCount = outstandingFinesCount; }
    public long getPaidFinesCount() { return paidFinesCount; }
    public void setPaidFinesCount(long paidFinesCount) { this.paidFinesCount = paidFinesCount; }
    public long getPendingPaymentsCount() { return pendingPaymentsCount; }
    public void setPendingPaymentsCount(long pendingPaymentsCount) { this.pendingPaymentsCount = pendingPaymentsCount; }
    public BigDecimal getTotalOutstandingAmount() { return totalOutstandingAmount; }
    public void setTotalOutstandingAmount(BigDecimal totalOutstandingAmount) { this.totalOutstandingAmount = totalOutstandingAmount; }
    public boolean isPayHereConfigured() { return payHereConfigured; }
    public void setPayHereConfigured(boolean payHereConfigured) { this.payHereConfigured = payHereConfigured; }
    public boolean isPayHereSandbox() { return payHereSandbox; }
    public void setPayHereSandbox(boolean payHereSandbox) { this.payHereSandbox = payHereSandbox; }
    public Map<String, String> getBankAccountInfo() { return bankAccountInfo; }
    public void setBankAccountInfo(Map<String, String> bankAccountInfo) { this.bankAccountInfo = bankAccountInfo; }
}
