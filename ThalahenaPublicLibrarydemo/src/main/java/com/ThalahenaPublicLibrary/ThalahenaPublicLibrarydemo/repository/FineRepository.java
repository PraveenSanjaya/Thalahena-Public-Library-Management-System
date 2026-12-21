package com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.repository;

import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.Fine;
import com.ThalahenaPublicLibrary.ThalahenaPublicLibrarydemo.entity.FineStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FineRepository extends JpaRepository<Fine, Long> {
    // Find fines by status
    List<Fine> findByStatus(FineStatus status);
    
    // Sum unpaid fines
    @Query("SELECT COALESCE(SUM(f.amount), 0) FROM Fine f WHERE f.status = 'UNPAID'")
    Double sumUnpaidFines();
    
    // Sum paid fines
    @Query("SELECT COALESCE(SUM(f.amount), 0) FROM Fine f WHERE f.status = 'PAID'")
    Double sumPaidFines();
    
    // Get all fines with transaction and user details
    @Query("SELECT f FROM Fine f JOIN f.transaction t JOIN t.user u")
    List<Fine> findAllWithDetails();

    @Query("SELECT COALESCE(SUM(f.amount), 0) FROM Fine f WHERE f.transaction.user.id = :userId AND f.status = 'UNPAID'")
    Double sumUnpaidFinesByUserId(@Param("userId") Long userId);

    @Query("SELECT f FROM Fine f JOIN FETCH f.transaction t JOIN FETCH t.book b JOIN FETCH t.user u WHERE u.id = :userId ORDER BY f.id DESC")
    List<Fine> findByMemberIdOrderByIdDesc(@Param("userId") Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM Fine f WHERE f.id = :id")
    Optional<Fine> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM Fine f WHERE f.id IN :ids")
    List<Fine> findAllByIdInForUpdate(@Param("ids") Collection<Long> ids);
}
