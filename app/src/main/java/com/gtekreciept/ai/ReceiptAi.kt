package com.gtekreciept.ai

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import android.util.Base64
import com.gtekreciept.data.ReceiptItem
import com.gtekreciept.data.ReceiptResult
import okhttp3.*
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

enum class Provider { DEEPSEEK, CLAUDE }

class ReceiptAi {
    private val client = OkHttpClient.Builder().connectTimeout(30,TimeUnit.SECONDS)
        .readTimeout(120,TimeUnit.SECONDS).writeTimeout(60,TimeUnit.SECONDS).build()

    suspend fun analyse(provider: Provider, key: String, bytes: ByteArray): ReceiptResult {
        require(key.isNotBlank()) { "Add the selected AI provider API key in Settings." }
        val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
        val prompt = """
            Extract every purchased line item from this receipt. Return ONLY valid JSON:
            {"invoiceNumber":"","date":"YYYY-MM-DD","vendor":"","items":[{"description":"","quantity":1.0,"unitPrice":0.0,"amount":0.0,"category":"Other"}]}
            One object per purchased item. Exclude subtotals, tax summaries, payment and grand total.
            Never invent unreadable data; use empty strings or 0. Use decimal numbers without currency symbols.
            Use reusable categories such as Fuel, Groceries, Food, Vehicle Maintenance, Hardware,
            Office, Travel, Utilities, Other. Currency is Brazilian Real (BRL).
        """.trimIndent()
        val body = if (provider == Provider.DEEPSEEK) {
            val parts = JSONArray()
                .put(JSONObject().put("type","text").put("text",prompt))
                .put(JSONObject().put("type","image_url").put("image_url",
                    JSONObject().put("url","data:image/jpeg;base64,$b64").put("detail","high")))
            JSONObject().put("model","deepseek-flash")
                .put("messages",JSONArray().put(JSONObject().put("role","user").put("content",parts)))
                .put("temperature",0.1)
        } else {
            val parts = JSONArray()
                .put(JSONObject().put("type","image").put("source",JSONObject()
                    .put("type","base64").put("media_type","image/jpeg").put("data",b64)))
                .put(JSONObject().put("type","text").put("text",prompt))
            JSONObject().put("model","claude-sonnet-4-5").put("max_tokens",4096)
                .put("messages",JSONArray().put(JSONObject().put("role","user").put("content",parts)))
        }
        val url = if (provider == Provider.DEEPSEEK) "https://api.deepseek.com/chat/completions"
                  else "https://api.anthropic.com/v1/messages"
        val req = Request.Builder().url(url)
            .post(body.toString().toRequestBody("application/json".toMediaType()))
        if (provider == Provider.DEEPSEEK) req.header("Authorization","Bearer $key")
        else req.header("x-api-key",key).header("anthropic-version","2023-06-01")
        val response = client.newCall(req.build()).execute()
        val responseText = response.body?.string().orEmpty()
        if (!response.isSuccessful) error("AI error ${response.code}: $responseText")
        val outer = JSONObject(responseText)
        val text = if (provider == Provider.DEEPSEEK)
            outer.getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content")
        else {
            val blocks=outer.getJSONArray("content")
            (0 until blocks.length()).mapNotNull { i -> blocks.getJSONObject(i).takeIf { it.optString("type")=="text" }?.optString("text") }.joinToString("\n")
        }
        val clean=text.trim().removePrefix("```json").removePrefix("```").removeSuffix("```").trim()
        val obj=JSONObject(clean.substring(clean.indexOf('{'),clean.lastIndexOf('}')+1))
        val arr=obj.optJSONArray("items") ?: JSONArray()
        val items=(0 until arr.length()).map { i ->
            val x=arr.getJSONObject(i)
            ReceiptItem(x.optString("description","Item"),x.optDouble("quantity",1.0),
                x.optDouble("unitPrice",0.0),x.optDouble("amount",0.0),x.optString("category","Other"))
        }
        require(items.isNotEmpty()) { "No receipt line items found." }
        return ReceiptResult(obj.optString("invoiceNumber"),obj.optString("date"),obj.optString("vendor"),items)
    }
}
