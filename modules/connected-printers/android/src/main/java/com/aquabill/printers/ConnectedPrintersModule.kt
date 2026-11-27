package com.aquabill.printers

import android.Manifest
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothSocket
import android.bluetooth.BluetoothStatusCodes
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb")

/** 58mm thermal paper is 384 dots wide at 203 dpi. */
private const val PRINT_WIDTH = 384

class ConnectedPrintersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ConnectedPrinters")

    AsyncFunction("list") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any>>()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val allowed = ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
        if (!allowed) return@AsyncFunction emptyList<Map<String, Any>>()
      }
      val manager = context.getSystemService(BluetoothManager::class.java) ?: return@AsyncFunction emptyList<Map<String, Any>>()
      val adapter = manager.adapter ?: return@AsyncFunction emptyList<Map<String, Any>>()
      val bonded = adapter.bondedDevices?.toList().orEmpty()
      val printers = bonded.filter { looksLikePrinter(it) }
      val shown = if (printers.isNotEmpty()) printers else bonded
      shown
        .sortedByDescending { isConnected(it) }
        .map { device ->
          mapOf(
            "name" to (device.name?.takeIf { it.isNotBlank() } ?: "Bluetooth device"),
            "address" to device.address,
            "connected" to isConnected(device)
          )
        }
    }

    /**
     * Renders a receipt from JSON lines on the phone (so Tamil uses the phone's fonts),
     * then sends it as a raster image to a paired Bluetooth printer.
     * Each line: { "t": text, "r": optional right-aligned value, "a": "c" for centred,
     * "b": bold, "s": "big" | "small", "rule": true for a divider }.
     * Resolves with the transport that worked ("spp" or "ble").
     */
    AsyncFunction("sendDocument") { address: String, json: String ->
      val context = appContext.reactContext ?: throw CodedException("The app is not ready. Try again.")
      if (!hasConnectPermission(context)) {
        throw CodedException("Allow Bluetooth access for AquaBill, then try again.")
      }
      val manager = context.getSystemService(BluetoothManager::class.java)
        ?: throw CodedException("Bluetooth is not available on this phone.")
      val adapter = manager.adapter ?: throw CodedException("Bluetooth is not available on this phone.")
      if (!adapter.isEnabled) throw CodedException("Turn on Bluetooth on this phone, then print again.")

      val device = try {
        adapter.getRemoteDevice(address)
      } catch (_: IllegalArgumentException) {
        throw CodedException("The saved printer address is invalid. Save the printer again in Settings.")
      }
      val raster = try {
        renderDocument(json)
      } catch (_: JSONException) {
        throw CodedException("Invalid receipt data.")
      }
      transmit(context, device, raster)
    }
  }
}

private fun hasConnectPermission(context: Context): Boolean {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
  return ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) ==
    PackageManager.PERMISSION_GRANTED
}

/** Tries classic serial (SPP) first, then Bluetooth LE. Returns the transport that worked. */
private fun transmit(context: Context, device: BluetoothDevice, bytes: ByteArray): String {
  val sppError: String
  try {
    sendOverSpp(device, bytes)
    return "spp"
  } catch (error: Exception) {
    sppError = error.message ?: error.javaClass.simpleName
  }
  try {
    sendOverBle(context, device, bytes)
    return "ble"
  } catch (error: Exception) {
    throw CodedException(
      "Could not print. Check the printer is on, has paper, and is paired. " +
        "(classic: $sppError; BLE: ${error.message ?: error.javaClass.simpleName})"
    )
  }
}

// MARK: - Rendering

/** Text laid out at (x, top). `lineWidth` > 0 means a horizontal rule of that thickness instead. */
private class Block(
  val top: Int,
  val height: Int,
  val x: Int,
  val left: StaticLayout?,
  val right: StaticLayout?,
  val rightX: Float,
  val lineWidth: Float,
)

private class BoxRect(val top: Int, val bottom: Int, val heavy: Boolean)

/** Space between a box border and its text. */
private const val BOX_PAD_X = 10
private const val BOX_PAD_Y = 6
private const val BOX_GAP = 8

/**
 * Item kinds: text ("t", optional "r"), { "rule": true, "heavy": bool } full-width line,
 * { "box": "start", "heavy": bool } / { "box": "end" } for a bordered section,
 * and { "hline": true } for a divider inside a box.
 */
private fun renderDocument(json: String): ByteArray {
  val items = JSONArray(json)
  val blocks = ArrayList<Block>()
  val boxes = ArrayList<BoxRect>()
  var y = 0
  var boxTop = -1
  var boxHeavy = false

  for (i in 0 until items.length()) {
    val item = items.getJSONObject(i)
    when {
      item.optString("box") == "start" -> {
        y += 2
        boxTop = y
        boxHeavy = item.optBoolean("heavy", false)
        y += BOX_PAD_Y
      }
      item.optString("box") == "end" -> {
        y += BOX_PAD_Y
        if (boxTop >= 0) boxes.add(BoxRect(boxTop, y, boxHeavy))
        boxTop = -1
        y += BOX_GAP
      }
      item.optBoolean("hline", false) -> {
        // Divider spans the full box width, so pull it out of the side padding.
        blocks.add(Block(y, 8, 0, null, null, 0f, 2f))
        y += 8
      }
      item.optBoolean("rule", false) -> {
        blocks.add(Block(y, 12, 0, null, null, 0f, if (item.optBoolean("heavy", false)) 4f else 2f))
        y += 12
      }
      else -> {
        val pad = if (boxTop >= 0) BOX_PAD_X else 0
        val block = measure(item, y, pad, PRINT_WIDTH - pad * 2)
        blocks.add(block)
        y += block.height
      }
    }
  }
  y += BOX_GAP

  val bitmap = Bitmap.createBitmap(PRINT_WIDTH, maxOf(y, 1), Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  canvas.drawColor(Color.WHITE)

  val linePaint = Paint().apply {
    color = Color.BLACK
    style = Paint.Style.STROKE
  }
  for (box in boxes) {
    linePaint.strokeWidth = if (box.heavy) 4f else 2f
    val inset = linePaint.strokeWidth / 2f
    canvas.drawRect(inset, box.top.toFloat(), PRINT_WIDTH - inset, box.bottom.toFloat(), linePaint)
  }
  for (block in blocks) {
    if (block.lineWidth > 0f) {
      linePaint.strokeWidth = block.lineWidth
      val lineY = block.top + block.height / 2f
      canvas.drawLine(0f, lineY, PRINT_WIDTH.toFloat(), lineY, linePaint)
      continue
    }
    canvas.save()
    canvas.translate(block.x.toFloat(), block.top.toFloat())
    block.left?.draw(canvas)
    if (block.right != null) {
      canvas.save()
      canvas.translate(block.rightX, 0f)
      block.right.draw(canvas)
      canvas.restore()
    }
    canvas.restore()
  }
  return encodeRaster(bitmap)
}

private fun measure(item: JSONObject, top: Int, x: Int, width: Int): Block {
  val spacing = if (item.optString("s") == "small") 2 else 6
  val size = when (item.optString("s")) {
    "big" -> 34f
    "small" -> 19f
    else -> 24f
  }
  val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.BLACK
    textSize = size
    typeface = Typeface.create(Typeface.DEFAULT, if (item.optBoolean("b", false)) Typeface.BOLD else Typeface.NORMAL)
  }
  val text = item.optString("t", "")
  val right = item.optString("r", "")
  val centred = item.optString("a") == "c"
  val rightWidth = if (right.isEmpty()) 0 else (width * 0.38f).toInt()
  val leftWidth = width - rightWidth

  val left = StaticLayout.Builder.obtain(text, 0, text.length, paint, leftWidth)
    .setAlignment(if (centred) Layout.Alignment.ALIGN_CENTER else Layout.Alignment.ALIGN_NORMAL)
    .setIncludePad(false)
    .build()
  val rightLayout = if (right.isEmpty()) {
    null
  } else {
    StaticLayout.Builder.obtain(right, 0, right.length, paint, rightWidth)
      .setAlignment(Layout.Alignment.ALIGN_OPPOSITE)
      .setIncludePad(false)
      .build()
  }
  val contentHeight = maxOf(left.height, rightLayout?.height ?: 0)
  return Block(top, contentHeight + spacing, x, left, rightLayout, leftWidth.toFloat(), 0f)
}

/** ESC/POS raster image (GS v 0), with init, feed and partial cut around it. */
private fun encodeRaster(bitmap: Bitmap): ByteArray {
  val width = bitmap.width
  val height = bitmap.height
  val bytesPerRow = (width + 7) / 8
  val pixels = IntArray(width * height)
  bitmap.getPixels(pixels, 0, width, 0, 0, width, height)

  val out = ByteArrayOutputStream()
  out.write(byteArrayOf(0x1B, 0x40))
  var y = 0
  while (y < height) {
    val rows = minOf(200, height - y)
    out.write(
      byteArrayOf(
        0x1D, 0x76, 0x30, 0x00,
        (bytesPerRow and 0xff).toByte(), ((bytesPerRow shr 8) and 0xff).toByte(),
        (rows and 0xff).toByte(), ((rows shr 8) and 0xff).toByte(),
      )
    )
    for (row in y until y + rows) {
      for (byteIndex in 0 until bytesPerRow) {
        var value = 0
        for (bit in 0 until 8) {
          val x = byteIndex * 8 + bit
          if (x < width) {
            val pixel = pixels[row * width + x]
            val luminance = Color.red(pixel) * 0.3 + Color.green(pixel) * 0.59 + Color.blue(pixel) * 0.11
            if (luminance < 140) value = value or (0x80 shr bit)
          }
        }
        out.write(value)
      }
    }
    y += rows
  }
  out.write(byteArrayOf(0x1B, 0x64, 0x04))
  out.write(byteArrayOf(0x1D, 0x56, 0x42, 0x00))
  return out.toByteArray()
}

// MARK: - Transport

private fun sendOverSpp(device: BluetoothDevice, bytes: ByteArray) {
  val socket = connectSpp(device)
  try {
    socket.outputStream.write(bytes)
    socket.outputStream.flush()
    // Give the printer time to finish reading the image before the link closes.
    Thread.sleep(1500L)
  } finally {
    try {
      socket.close()
    } catch (_: IOException) {
    }
  }
}

private fun connectSpp(device: BluetoothDevice): BluetoothSocket {
  try {
    val socket = device.createRfcommSocketToServiceRecord(SPP_UUID)
    socket.connect()
    return socket
  } catch (_: IOException) {
    // Many cheap thermal printers do not advertise the SPP record; try RFCOMM channel 1 directly.
  }
  val method = device.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
  val socket = method.invoke(device, 1) as BluetoothSocket
  socket.connect()
  return socket
}

private fun sendOverBle(context: Context, device: BluetoothDevice, bytes: ByteArray) {
  val callback = PrinterGattCallback()
  val gatt = device.connectGatt(context, false, callback, BluetoothDevice.TRANSPORT_LE)
    ?: throw IOException("Could not start a Bluetooth LE connection.")
  try {
    val characteristic = try {
      callback.servicesReady.get(15, TimeUnit.SECONDS)
    } catch (error: Exception) {
      throw IOException(error.message ?: "No Bluetooth LE printing service found.")
    }
    val writeType = if (characteristic.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE != 0) {
      BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
    } else {
      BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
    }
    // Ask for a bigger MTU so the image goes in fewer writes; fall back to the 20-byte default.
    val mtu = if (gatt.requestMtu(185)) {
      try {
        callback.mtuReady.get(5, TimeUnit.SECONDS)
      } catch (_: Exception) {
        23
      }
    } else {
      23
    }
    val chunkSize = minOf(mtu - 3, 180).coerceAtLeast(20)
    var offset = 0
    while (offset < bytes.size) {
      val end = minOf(offset + chunkSize, bytes.size)
      val ok = writeChunk(gatt, characteristic, bytes.copyOfRange(offset, end), writeType, callback)
      if (!ok) throw IOException("The printer stopped accepting data.")
      offset = end
    }
    Thread.sleep(1000L)
  } finally {
    try {
      gatt.disconnect()
    } catch (_: Exception) {
    }
    try {
      gatt.close()
    } catch (_: Exception) {
    }
  }
}

private fun writeChunk(
  gatt: BluetoothGatt,
  characteristic: BluetoothGattCharacteristic,
  part: ByteArray,
  writeType: Int,
  callback: PrinterGattCallback,
): Boolean {
  callback.writeResults.clear()
  val started = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
    gatt.writeCharacteristic(characteristic, part, writeType) == BluetoothStatusCodes.SUCCESS
  } else {
    @Suppress("DEPRECATION")
    run {
      characteristic.writeType = writeType
      characteristic.value = part
      gatt.writeCharacteristic(characteristic)
    }
  }
  if (!started) return false
  val status = callback.writeResults.poll(5, TimeUnit.SECONDS) ?: return false
  return status == BluetoothGatt.GATT_SUCCESS
}

private class PrinterGattCallback : BluetoothGattCallback() {
  val servicesReady = CompletableFuture<BluetoothGattCharacteristic>()
  val mtuReady = CompletableFuture<Int>()
  val writeResults = LinkedBlockingQueue<Int>()

  override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
    if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
      if (!gatt.discoverServices()) {
        servicesReady.completeExceptionally(IOException("Could not read printer services."))
      }
    } else if (!servicesReady.isDone) {
      servicesReady.completeExceptionally(IOException("Printer is not reachable over Bluetooth LE."))
    }
  }

  override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
    if (status != BluetoothGatt.GATT_SUCCESS) {
      servicesReady.completeExceptionally(IOException("Could not read printer services."))
      return
    }
    val characteristic = findWritable(gatt.services)
    if (characteristic == null) {
      servicesReady.completeExceptionally(IOException("No writable printing channel on this printer."))
    } else {
      servicesReady.complete(characteristic)
    }
  }

  override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
    mtuReady.complete(if (status == BluetoothGatt.GATT_SUCCESS) mtu else 23)
  }

  override fun onCharacteristicWrite(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
    writeResults.offer(status)
  }
}

/** Prefer the services most cheap thermal printers use (FF00, FFE0, 49535343-...), then any writable one. */
private fun findWritable(services: List<BluetoothGattService>): BluetoothGattCharacteristic? {
  val writable = services
    .flatMap { it.characteristics }
    .filter {
      it.properties and (BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
    }
  val preferred = writable.firstOrNull { characteristic ->
    val uuid = characteristic.service?.uuid?.toString()?.lowercase().orEmpty()
    uuid.startsWith("0000ff00") || uuid.startsWith("0000ffe0") || uuid.startsWith("49535343")
  }
  return preferred ?: writable.firstOrNull()
}

private fun looksLikePrinter(device: BluetoothDevice): Boolean {
  val major = device.bluetoothClass?.majorDeviceClass
  if (major == BluetoothClass.Device.Major.IMAGING) return true
  val name = device.name?.lowercase() ?: return false
  return listOf("print", "printer", "pos", "thermal", "mtp", "rpp", "btp", "pt-210", "goojprt").any { name.contains(it) }
}

private fun isConnected(device: BluetoothDevice): Boolean {
  return try {
    val method = device.javaClass.getMethod("isConnected")
    method.invoke(device) as? Boolean ?: false
  } catch (_: Exception) {
    false
  }
}
