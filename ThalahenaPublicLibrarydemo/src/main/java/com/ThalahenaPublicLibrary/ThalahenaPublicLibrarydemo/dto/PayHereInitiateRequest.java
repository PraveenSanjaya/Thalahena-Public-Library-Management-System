package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.dto;

import java.util.List;

public class PayHereInitiateRequest {
    private Long fineId;
    private List<Long> fineIds;

    public Long getFineId() { return fineId; }
    public void setFineId(Long fineId) { this.fineId = fineId; }
    public List<Long> getFineIds() { return fineIds; }
    public void setFineIds(List<Long> fineIds) { this.fineIds = fineIds; }
}
