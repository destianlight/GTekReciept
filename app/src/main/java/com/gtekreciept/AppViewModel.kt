package com.gtekreciept

import android.app.Application
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.gtekreciept.ai.*
import com.gtekreciept.data.*
import com.gtekreciept.security.KeyVault
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import java.io.ByteArrayOutputStream
import java.time.LocalDate

data class ScreenState(
    val expenses: List<Expense> = emptyList(), val pending: ReceiptResult? = null,
    val busy: Boolean = false, val message: String = "", val duplicate: Boolean = false,
    val provider: Provider = Provider.DEEPSEEK, val language: String = "en",
    val from: String = LocalDate.now().withDayOfMonth(1).toString(),
    val to: String = LocalDate.now().toString(), val report: List<Expense> = emptyList()
)

class AppViewModel(app: Application): AndroidViewModel(app) {
    private val dao=AppDatabase.get(app).dao()
    private val vault=KeyVault(app)
    private val ai=ReceiptAi()
    private val _s=MutableStateFlow(ScreenState())
    val state=_s.asStateFlow()
    init {
        _s.value=_s.value.copy(
            provider=runCatching { Provider.valueOf(vault.get("provider")) }.getOrDefault(Provider.DEEPSEEK),
            language=vault.get("language").ifBlank { "en" })
        viewModelScope.launch { dao.observeAll().collect { _s.value=_s.value.copy(expenses=it) } }
        refresh()
    }
    fun tr(en:String,pt:String)=if(_s.value.language=="pt") pt else en
    fun provider(p:Provider) { vault.put("provider",p.name); _s.value=_s.value.copy(provider=p) }
    fun language(v:String) { vault.put("language",v); _s.value=_s.value.copy(language=v) }
    fun key(p:Provider)=vault.get(if(p==Provider.DEEPSEEK) "deepseek" else "claude")
    fun saveKey(p:Provider,v:String) { vault.put(if(p==Provider.DEEPSEEK) "deepseek" else "claude",v); _s.value=_s.value.copy(message=tr("API key saved.","Chave API guardada.")) }
    fun analyse(uri:Uri) { viewModelScope.launch {
        _s.value=_s.value.copy(busy=true,message="",pending=null,duplicate=false)
        try {
            val bytes=withContext(Dispatchers.IO) {
                val bitmap=getApplication<Application>().contentResolver.openInputStream(uri)!!.use { BitmapFactory.decodeStream(it)!! }
                val scale=minOf(1f,2000f/maxOf(bitmap.width,bitmap.height))
                val resized=if(scale<1f) Bitmap.createScaledBitmap(bitmap,(bitmap.width*scale).toInt(),(bitmap.height*scale).toInt(),true) else bitmap
                ByteArrayOutputStream().use { out ->
                    resized.compress(Bitmap.CompressFormat.JPEG,88,out)
                    if(resized!==bitmap) resized.recycle()
                    bitmap.recycle()
                    out.toByteArray()
                }
            }
            val s=_s.value
            val result=withContext(Dispatchers.IO) { ai.analyse(s.provider,key(s.provider),bytes) }
            _s.value=_s.value.copy(busy=false,pending=result)
        } catch(e:Exception) { _s.value=_s.value.copy(busy=false,message=e.message ?: "AI error") }
    } }
    fun save(force:Boolean=false) { val r=_s.value.pending ?: return
        viewModelScope.launch {
            val v=r.vendor.ifBlank { "Unknown vendor" }
            val duplicate=if(r.invoiceNumber.isNotBlank()) dao.duplicate(v,r.date,r.invoiceNumber)>0 else dao.sameVendorDate(v,r.date)>0
            if(duplicate && !force) {
                _s.value=_s.value.copy(duplicate=true,message=tr("Possible duplicate receipt. Check before saving.","Possível recibo duplicado. Verifique antes de guardar."))
                return@launch
            }
            dao.insertAll(r.items.map { Expense(invoiceNumber=r.invoiceNumber,date=r.date.ifBlank { LocalDate.now().toString() },
                vendor=v,description=it.description,quantity=it.quantity,unitPrice=it.unitPrice,amount=it.amount,category=it.category) })
            _s.value=_s.value.copy(pending=null,duplicate=false,message=tr("Items saved.","Itens guardados."))
            refresh()
        }
    }
    fun discard() { _s.value=_s.value.copy(pending=null,duplicate=false) }
    fun dates(from:String,to:String) { _s.value=_s.value.copy(from=from,to=to); refresh() }
    fun refresh() { viewModelScope.launch { val s=_s.value; _s.value=_s.value.copy(report=runCatching { dao.between(s.from,s.to) }.getOrDefault(emptyList())) } }
    fun delete(id:Long) { viewModelScope.launch { dao.delete(id); refresh() } }
}
