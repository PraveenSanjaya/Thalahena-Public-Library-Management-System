package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;

/**
 * Maps a single FinePayment to one or more Fine records without duplicating payment rows.
 */
@Entity
@Table(name = "fine_payment_allocations", indexes = {
        @Index(name = "idx_fpa_payment", columnList = "payment_id"),
        @Index(name = "idx_fpa_fine", columnList = "fine_id")
}, uniqueConstraints = {
        @UniqueConstraint(name = "uk_payment_fine", columnNames = {"payment_id", "fine_id"})
})
public class FinePaymentAllocation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_id", nullable = false)
    private FinePayment payment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fine_id", nullable = false)
    private Fine fine;

    @Column(name = "allocated_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal allocatedAmount;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public FinePayment getPayment() { return payment; }
    public void setPayment(FinePayment payment) { this.payment = payment; }
    public Fine getFine() { return fine; }
    public void setFine(Fine fine) { this.fine = fine; }
    public BigDecimal getAllocatedAmount() { return allocatedAmount; }
    public void setAllocatedAmount(BigDecimal allocatedAmount) { this.allocatedAmount = allocatedAmount; }
}
