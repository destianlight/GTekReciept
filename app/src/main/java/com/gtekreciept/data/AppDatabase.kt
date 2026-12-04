package com.gtekreciept.data
import android.content.Context
import androidx.room.*

@Dao
interface ExpenseDao {
    @Insert suspend fun insertAll(rows: List<Expense>)
    @Query("SELECT * FROM expenses ORDER BY date DESC, id DESC") fun observeAll(): kotlinx.coroutines.flow.Flow<List<Expense>>
    @Query("SELECT * FROM expenses WHERE date BETWEEN :from AND :to ORDER BY date, vendor, id") suspend fun between(from: String, to: String): List<Expense>
    @Query("SELECT COUNT(*) FROM expenses WHERE LOWER(vendor)=LOWER(:vendor) AND date=:date AND LOWER(invoiceNumber)=LOWER(:invoice)") suspend fun duplicate(vendor: String, date: String, invoice: String): Int
    @Query("SELECT COUNT(*) FROM expenses WHERE LOWER(vendor)=LOWER(:vendor) AND date=:date") suspend fun sameVendorDate(vendor: String, date: String): Int
    @Query("DELETE FROM expenses WHERE id=:id") suspend fun delete(id: Long)
}
@Database(entities=[Expense::class], version=1, exportSchema=false)
abstract class AppDatabase: RoomDatabase() {
    abstract fun dao(): ExpenseDao
    companion object {
        @Volatile private var instance: AppDatabase? = null
        fun get(c: Context) = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(c.applicationContext, AppDatabase::class.java, "gtekreciept.db").build().also { instance=it }
        }
    }
}
