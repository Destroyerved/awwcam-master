package app.awwcam.nativecamera.camera.controller

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.abs
import kotlin.math.atan2

class OrientationSensor(context: Context) : SensorEventListener {

    private val sensorManager = context.getSystemService(SensorManager::class.java)
    private val accelSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

    private val _rollDegrees = MutableStateFlow(0f)
    val rollDegrees: StateFlow<Float> = _rollDegrees.asStateFlow()

    private val _deviceRotationDegrees = MutableStateFlow(0)
    val deviceRotationDegrees: StateFlow<Int> = _deviceRotationDegrees.asStateFlow()

    private var smoothedTilt = 0f

    fun start() {
        val mgr = sensorManager ?: return
        val sensor = accelSensor ?: return
        mgr.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
    }

    fun stop() {
        sensorManager?.unregisterListener(this)
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type != Sensor.TYPE_ACCELEROMETER) return
        val x = event.values[0]
        val y = event.values[1]
        val z = event.values[2]

        // Discrete 90-degree orientation when device isn't flat on a table
        if (abs(z) < 8.5f) {
            val angle = Math.toDegrees(atan2(x.toDouble(), y.toDouble())).toFloat()
            val discrete = when {
                angle in -45f..45f -> 0
                angle in 45f..135f -> 270
                angle in -135f..-45f -> 90
                else -> 180
            }
            _deviceRotationDegrees.value = discrete

            // Horizon roll deviation relative to nearest 90-degree cardinal axis
            val cardinal = when (discrete) {
                90 -> -90f
                270 -> 90f
                180 -> if (angle >= 0) 180f else -180f
                else -> 0f
            }
            val rawDeviation = (angle - cardinal).coerceIn(-45f, 45f)
            smoothedTilt = smoothedTilt * 0.78f + rawDeviation * 0.22f
            _rollDegrees.value = smoothedTilt
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}
