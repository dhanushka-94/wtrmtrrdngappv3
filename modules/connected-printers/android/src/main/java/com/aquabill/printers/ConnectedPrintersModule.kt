package com.aquabill.printers

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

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
  }
}

private fun looksLikePrinter(device: BluetoothDevice): Boolean {
  val major = device.bluetoothClass?.majorDeviceClass
  if (major == BluetoothClass.Device.Major.IMAGING) return true
  val name = device.name?.lowercase() ?: return false
  return listOf("print", "printer", "pos", "thermal", "mtp", "rpp", "btp").any { name.contains(it) }
}

private fun isConnected(device: BluetoothDevice): Boolean {
  return try {
    val method = device.javaClass.getMethod("isConnected")
    method.invoke(device) as? Boolean ?: false
  } catch (_: Exception) {
    false
  }
}
