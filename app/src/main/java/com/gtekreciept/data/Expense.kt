package com.gtekreciept.data
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "expenses")
data class Expense(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val invoiceNumber: String = "",
    val date: String,
    val vendor: String,
    val description: String,
    val quantity: Double,
    val unitPrice: Double,
    val amount: Double,
    val category: String
)
data class ReceiptItem(val description: String, val quantity: Double, val unitPrice: Double, val amount: Double, val category: String)
data class ReceiptResult(val invoiceNumber: String, val date: String, val vendor: String, val items: List<ReceiptItem>)
