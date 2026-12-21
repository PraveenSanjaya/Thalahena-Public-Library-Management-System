package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity;

/**
 * Lifecycle statuses for fine payment records.
 */
public enum PaymentStatus {
    PENDING,
    SUCCESS,
    FAILED,
    CANCELLED,
    PENDING_VERIFICATION,
    REJECTED,
    REFUNDED
}
