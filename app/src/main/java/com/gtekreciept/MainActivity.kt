package com.gtekreciept

import android.os.Bundle
import android.net.Uri
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.gtekreciept.ai.Provider
import com.gtekreciept.data.Expense
import java.io.File
import java.text.NumberFormat
import java.util.Locale

class MainActivity:ComponentActivity() {
    private val vm:AppViewModel by viewModels()
    override fun onCreate(savedInstanceState:Bundle?) { super.onCreate(savedInstanceState); setContent { App(vm) } }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun App(vm:AppViewModel) {
    val s by vm.state.collectAsState()
    val ctx= LocalContext.current
    var page by remember { mutableStateOf("home") }
    var keyText by remember(s.provider) { mutableStateOf(vm.key(s.provider)) }
    val file=remember { File(ctx.cacheDir,"camera/receipt_${System.currentTimeMillis()}.jpg").apply { parentFile?.mkdirs() } }
    val uri=remember { FileProvider.getUriForFile(ctx,"${ctx.packageName}.fileprovider",file) }
    val camera=rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if(ok) vm.analyse(uri) }
    val gallery=rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { it?.let(vm::analyse) }
    val export=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { dest ->
        if(dest!=null) runCatching {
            val csv=csv(s.report,s.language)
            ctx.contentResolver.openOutputStream(dest)!!.bufferedWriter(Charsets.UTF_8).use { it.write("\uFEFF"); it.write(csv) }
        }.onSuccess { Toast.makeText(ctx,vm.tr("CSV exported","CSV exportado"),Toast.LENGTH_SHORT).show() }
         .onFailure { Toast.makeText(ctx,it.message,Toast.LENGTH_LONG).show() }
    }
    MaterialTheme(colorScheme=lightColorScheme(primary=androidx.compose.ui.graphics.Color(0xFF0B1F3A),secondary=androidx.compose.ui.graphics.Color(0xFFF97316))) {
        Scaffold(topBar={ TopAppBar(title={ Text("GTekReciept",fontWeight=FontWeight.Bold) },actions={ IconButton(onClick={page="settings"}) { Icon(Icons.Default.Settings,null) } }) },
            bottomBar={ NavigationBar {
                listOf("home" to vm.tr("Home","Início"),"expenses" to vm.tr("Expenses","Despesas"),"reports" to vm.tr("Reports","Relatórios"),"settings" to vm.tr("Settings","Definições")).forEach { (p,label) ->
                    NavigationBarItem(selected=page==p,onClick={page=p},icon={Icon(when(p){"home"->Icons.Default.Home;"expenses"->Icons.Default.ReceiptLong;"reports"->Icons.Default.BarChart;else->Icons.Default.Settings},null)},label={Text(label)})
                }
            } }) { pad ->
            Column(Modifier.fillMaxSize().padding(pad).padding(16.dp)) {
                if(s.busy) { LinearProgressIndicator(Modifier.fillMaxWidth()); Text(vm.tr("Reading receipt with AI…","A ler o recibo com IA…")) }
                if(s.message.isNotBlank()) Text(s.message,Modifier.padding(vertical=6.dp),color=MaterialTheme.colorScheme.error)
                if(s.pending!=null) { page="review" }
                when(page) {
                    "home" -> Home(s,vm,{camera.launch(uri)},{gallery.launch("image/*")})
                    "expenses" -> Expenses(s.expenses,vm)
                    "reports" -> Reports(s,vm) { export.launch("GTekReciept_${s.from}_${s.to}.csv") }
                    "settings" -> Settings(s,vm,keyText,{keyText=it})
                    "review" -> Review(s,vm)
                }
            }
        }
    }
}

@Composable private fun Home(s:ScreenState,vm:AppViewModel,camera:()->Unit,gallery:()->Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.primary)) {
            Column(Modifier.padding(20.dp)) {
                Text(vm.tr("All recorded expenses","Todas as despesas"),color=MaterialTheme.colorScheme.onPrimary)
                Text(brl(s.expenses.sumOf{it.amount}),style=MaterialTheme.typography.headlineLarge,color=MaterialTheme.colorScheme.onPrimary,fontWeight=FontWeight.Bold)
                Text("${s.expenses.size} ${vm.tr("line items","itens")}",color=MaterialTheme.colorScheme.onPrimary)
            }
        }
        Button(onClick=camera,Modifier.fillMaxWidth().height(54.dp)) { Icon(Icons.Default.CameraAlt,null); Spacer(Modifier.width(8.dp)); Text(vm.tr("Scan receipt","Digitalizar recibo")) }
        OutlinedButton(onClick=gallery,Modifier.fillMaxWidth()) { Icon(Icons.Default.Image,null); Spacer(Modifier.width(8.dp)); Text(vm.tr("Choose image","Escolher imagem")) }
        Text(vm.tr("Recent expenses","Despesas recentes"),style=MaterialTheme.typography.titleLarge)
        s.expenses.take(5).forEach { ExpenseCard(it) }
    }
}
@Composable private fun Expenses(rows:List<Expense>,vm:AppViewModel) {
    if(rows.isEmpty()) Text(vm.tr("No expenses yet.","Ainda sem despesas."))
    else LazyColumn(verticalArrangement=Arrangement.spacedBy(8.dp)) { items(rows,key={it.id}) { r ->
        Card(Modifier.fillMaxWidth()) { Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Text(r.description,fontWeight=FontWeight.Bold); Text("${r.vendor} • ${r.date}",style=MaterialTheme.typography.bodySmall); Text(r.category,style=MaterialTheme.typography.labelSmall) }
            Column(horizontalAlignment=Alignment.End) { Text(brl(r.amount),fontWeight=FontWeight.Bold); TextButton(onClick={vm.delete(r.id)}) { Text(vm.tr("Delete","Apagar")) } }
        } }
    } }
}
@Composable private fun ExpenseCard(r:Expense) {
    Card(Modifier.fillMaxWidth()) { Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text(r.description,fontWeight=FontWeight.SemiBold); Text("${r.vendor} • ${r.date}",style=MaterialTheme.typography.bodySmall); Text(r.category,style=MaterialTheme.typography.labelSmall) }
        Text(brl(r.amount),fontWeight=FontWeight.Bold)
    } }
}
@Composable private fun Reports(s:ScreenState,vm:AppViewModel,export:()->Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(10.dp)) {
        Text(vm.tr("Expense report","Relatório de despesas"),style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
        OutlinedTextField(s.from,{vm.dates(it,s.to)},label={Text(vm.tr("From (YYYY-MM-DD)","De (AAAA-MM-DD)"))},modifier=Modifier.fillMaxWidth(),singleLine=true)
        OutlinedTextField(s.to,{vm.dates(s.from,it)},label={Text(vm.tr("To (YYYY-MM-DD)","Até (AAAA-MM-DD)"))},modifier=Modifier.fillMaxWidth(),singleLine=true)
        val total=s.report.sumOf{it.amount}
        Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp)) { Text(vm.tr("Total","Total")); Text(brl(total),style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Bold); Text("${s.report.size} ${vm.tr("items","itens")}") } }
        Text(vm.tr("By category","Por categoria"),style=MaterialTheme.typography.titleMedium)
        s.report.groupBy{it.category}.mapValues{it.value.sumOf{r->r.amount}}.toList().sortedByDescending{it.second}.forEach { (cat,value) ->
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) { Text(cat); Text(brl(value),fontWeight=FontWeight.SemiBold) }
        }
        Button(onClick=export,Modifier.fillMaxWidth(),enabled=s.report.isNotEmpty()) { Icon(Icons.Default.FileDownload,null); Spacer(Modifier.width(8.dp)); Text(vm.tr("Export CSV","Exportar CSV")) }
    }
}
@Composable private fun Settings(s:ScreenState,vm:AppViewModel,key:String,onKey:(String)->Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        Text(vm.tr("Language","Idioma"),style=MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            FilterChip(s.language=="en",{vm.language("en")},label={Text("English")})
            FilterChip(s.language=="pt",{vm.language("pt")},label={Text("Português")})
        }
        Divider()
        Text(vm.tr("AI provider","Fornecedor de IA"),style=MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            FilterChip(s.provider==Provider.DEEPSEEK,{vm.provider(Provider.DEEPSEEK)},label={Text("DeepSeek")})
            FilterChip(s.provider==Provider.CLAUDE,{vm.provider(Provider.CLAUDE)},label={Text("Claude")})
        }
        OutlinedTextField(key,onKey,modifier=Modifier.fillMaxWidth(),singleLine=true,label={Text(if(s.provider==Provider.DEEPSEEK) "DeepSeek API key" else "Anthropic Claude API key")})
        Button(onClick={vm.saveKey(s.provider,key)},Modifier.fillMaxWidth()) { Icon(Icons.Default.Save,null); Spacer(Modifier.width(8.dp)); Text(vm.tr("Save API key","Guardar chave API")) }
        Text(vm.tr("API keys are encrypted with Android Keystore and stored on this phone. Receipt images are sent directly to the selected AI provider.","As chaves são encriptadas pelo Android Keystore e guardadas neste telemóvel. As imagens são enviadas diretamente ao fornecedor de IA."),style=MaterialTheme.typography.bodySmall)
        Text(vm.tr("Currency: Brazilian Real (BRL)","Moeda: Real brasileiro (BRL)"),fontWeight=FontWeight.Bold)
    }
}
@Composable private fun Review(s:ScreenState,vm:AppViewModel) {
    val r=s.pending ?: return
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(9.dp)) {
        Text(vm.tr("Review extracted receipt","Rever recibo extraído"),style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
        Text("${vm.tr("Vendor","Fornecedor")}: ${r.vendor}")
        Text("${vm.tr("Invoice","Fatura")}: ${r.invoiceNumber.ifBlank{"—"}}")
        Text("${vm.tr("Date","Data")}: ${r.date}")
        Divider()
        r.items.forEach { item -> Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(12.dp)) {
            Text(item.description,fontWeight=FontWeight.Bold); Text("${item.category} • ${item.quantity} × ${brl(item.unitPrice)}"); Text(brl(item.amount),fontWeight=FontWeight.SemiBold)
        } } }
        Text("${vm.tr("Items total","Total dos itens")}: ${brl(r.items.sumOf{it.amount})}",fontWeight=FontWeight.Bold)
        if(s.duplicate) Text(s.message,color=MaterialTheme.colorScheme.error)
        Button(onClick={vm.save(s.duplicate)},Modifier.fillMaxWidth()) { Text(if(s.duplicate) vm.tr("Save anyway","Guardar mesmo assim") else vm.tr("Save items","Guardar itens")) }
        OutlinedButton(onClick=vm::discard,Modifier.fillMaxWidth()) { Text(vm.tr("Discard","Descartar")) }
    }
}
private fun brl(v:Double)=NumberFormat.getCurrencyInstance(Locale.forLanguageTag("pt-BR")).format(v)
private fun csv(rows:List<Expense>,lang:String):String {
    val heads=if(lang=="pt") listOf("Número da fatura","Data","Fornecedor","Descrição","Quantidade","Preço unitário","Valor","Categoria")
        else listOf("Invoice number","Date","Vendor","Description","Quantity","Unit price","Amount","Category")
    fun q(v:String)="\""+v.replace("\"","\"\"")+"\""
    val out=mutableListOf(heads.joinToString(";"){q(it)})
    rows.forEach { r -> out+=listOf(r.invoiceNumber,r.date,r.vendor,r.description,r.quantity.toString(),r.unitPrice.toString(),r.amount.toString(),r.category).joinToString(";"){q(it)} }
    return out.joinToString("\r\n")
}
