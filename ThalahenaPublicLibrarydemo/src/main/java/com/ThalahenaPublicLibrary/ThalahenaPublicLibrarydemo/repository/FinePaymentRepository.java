package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.repository;

import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.FinePayment;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.PaymentMethod;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.PaymentStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FinePaymentRepository extends JpaRepository<FinePayment, Long> {

    List<FinePayment> findByMemberIdOrderByCreatedAtDesc(Long memberId);

    List<FinePayment> findAllByOrderByCreatedAtDesc();

    List<FinePayment> findByPaymentMethodOrderByCreatedAtDesc(PaymentMethod paymentMethod);

    List<FinePayment> findByPaymentMethodAndPaymentStatusOrderByCreatedAtDesc(PaymentMethod paymentMethod, PaymentStatus paymentStatus);

    Optional<FinePayment> findByGatewayOrderId(String gatewayOrderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM FinePayment p WHERE p.gatewayOrderId = :orderId")
    Optional<FinePayment> findByGatewayOrderIdForUpdate(@Param("orderId") String orderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM FinePayment p WHERE p.id = :id")
    Optional<FinePayment> findByIdForUpdate(@Param("id") Long id);

    boolean existsByBankReferenceIgnoreCase(String bankReference);

    @Query("SELECT COUNT(a) > 0 FROM FinePaymentAllocation a WHERE a.fine.id = :fineId AND a.payment.paymentStatus IN :statuses")
    boolean existsByFineIdAndStatusIn(@Param("fineId") Long fineId, @Param("statuses") Collection<PaymentStatus> statuses);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM FinePayment p WHERE p.paymentStatus = :status")
    BigDecimal sumAmountByStatus(@Param("status") PaymentStatus status);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM FinePayment p WHERE p.paymentMethod = :method AND p.paymentStatus = :status")
    BigDecimal sumAmountByMethodAndStatus(@Param("method") PaymentMethod method, @Param("status") PaymentStatus status);

    long countByPaymentMethodAndPaymentStatus(PaymentMethod method, PaymentStatus status);

    long countByPaymentStatus(PaymentStatus status);
}
