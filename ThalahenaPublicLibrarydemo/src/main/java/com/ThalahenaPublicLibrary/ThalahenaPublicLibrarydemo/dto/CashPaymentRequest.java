package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto;

import java.math.BigDecimal;
import java.util.List;

public class CashPaymentRequest {
    private Long fineId;
    private List<Long> fineIds;
    private BigDecimal amountReceived;
    private String notes;

    public Long getFineId() { return fineId; }
    public void setFineId(Long fineId) { this.fineId = fineId; }
    public List<Long> getFineIds() { return fineIds; }
    public void setFineIds(List<Long> fineIds) { this.fineIds = fineIds; }
    public BigDecimal getAmountReceived() { return amountReceived; }
    public void setAmountReceived(BigDecimal amountReceived) { this.amountReceived = amountReceived; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
