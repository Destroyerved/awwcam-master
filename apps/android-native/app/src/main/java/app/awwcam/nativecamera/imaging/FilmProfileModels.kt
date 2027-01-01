package app.awwcam.nativecamera.imaging

import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
data class ToneCurveConfig(
    val blackPoint: Float = 0f,
    val whitePoint: Float = 1f,
    val gamma: Float = 1f,
    val shadows: Float = 0f,
    val midtones: Float = 0f,
    val highlights: Float = 0f,
    val fade: Float = 0f
)

@Serializable
data class GrainConfig(
    val amount: Float = 0f,
    val size: Float = 1f,
    val roughness: Float = 0.5f
)

@Serializable
data class HalationConfig(
    val strength: Float = 0f,
    val threshold: Float = 0.85f,
    val radius: Float = 8f,
    val color: List<Float> = listOf(1f, 0.32f, 0.12f)
)

@Serializable
data class BloomConfig(
    val strength: Float = 0f,
    val threshold: Float = 0.85f,
    val radius: Float = 8f
)

@Serializable
data class VignetteConfig(
    val strength: Float = 0f,
    val radius: Float = 0.55f,
    val softness: Float = 0.45f
)

@Serializable
data class LightLeakConfig(
    val strength: Float = 0f,
    val color: List<Float> = listOf(1f, 0.45f, 0.15f),
    val corner: Int = 0
)

@Serializable
data class SwatchConfig(
    val background: String = "",
    val label: String = "",
    val ink: String = "#F5F5F0"
)

/** What a small sensor, a tape or a cheap lens does to a picture. */
@Serializable
data class DigitalConfig(
    val softness: Float = 0f,
    val chromaNoise: Float = 0f,
    val bleed: Float = 0f,
    val smear: Float = 0f,
    val scanlines: Float = 0f,
    val flicker: Float = 0f,
    val monoTint: List<Float> = listOf(1f, 1f, 1f)
)

/** Set for a look that is a whole camera: it brings its own shape, print and date along. */
@Serializable
data class CameraInfo(
    val year: Int,
    val group: String,
    val kind: String,
    val glow: String,
    val frame: String = PrintFrame.NONE,
    val stampColor: String = DateStamp.AMBER
)

@Serializable
data class FilmProfile(
    val id: String,
    val code: String,
    val name: String,
    val title: String,
    val mark: String,
    val category: String,
    val engineGroup: String,
    val description: String,
    val aspectRatio: Float,
    val format: String,
    val colorMatrix: List<Float>,
    val whiteBalance: List<Float>,
    val toneCurve: ToneCurveConfig,
    val contrast: Float,
    val saturation: Float,
    val highlightResponse: Float,
    val shadowResponse: Float,
    val grain: GrainConfig,
    val halation: HalationConfig,
    val bloom: BloomConfig,
    val vignette: VignetteConfig,
    val lightLeak: LightLeakConfig,
    val shadowTint: List<Float>,
    val highlightTint: List<Float>,
    val sharpening: Float,
    val noise: Float,
    val jpegStrength: Float,
    val lensDistortion: Float,
    val chromaticAberration: Float,
    val flashProfile: Float,
    val dateStampSupport: Boolean,
    val monochrome: Boolean,
    val lutRef: String? = null,
    val defaultStrength: Float = 1f,
    val supportedStages: List<String> = emptyList(),
    val swatch: SwatchConfig = SwatchConfig(),
    val isCustom: Boolean = false,
    val baseProfileId: String? = null,
    /** How many pixels the short side really has, or 0 for the usual detail of its kind. */
    val detail: Int = 0,
    val digital: DigitalConfig = DigitalConfig(),
    val camera: CameraInfo? = null
)

@Serializable
data class FilmProfileCatalog(
    val schemaVersion: Int,
    val profiles: List<FilmProfile>
)

/** The cameras, and the looks that came with them (packages/film-profiles/data/cameras.json). */
@Serializable
data class CameraCatalog(
    val schemaVersion: Int,
    val looks: List<FilmProfile>,
    val cameras: List<FilmProfile>
)

@Serializable
data class AdjustmentValues(
    val intensity: Float = 100f,
    val exposure: Float = 0f,
    val contrast: Float = 0f,
    val gamma: Float? = null,
    val highlights: Float = 0f,
    val shadows: Float = 0f,
    val blacks: Float = 0f,
    val whites: Float = 0f,
    val saturation: Float = 0f,
    val temperature: Float = 0f,
    val tint: Float = 0f,
    val grain: Float = 100f,
    val vignette: Float = 100f,
    val sharpness: Float = 0f
)

@Serializable
data class ColorTreatmentRecipe(
    val type: String = "none",
    val monochromeColor: String? = null,
    val monochromeStrength: Float? = null,
    val duotoneShadowColor: String? = null,
    val duotoneHighlightColor: String? = null,
    val duotoneStrength: Float? = null,
    val duotoneMidpoint: Float? = null
)

@Serializable
data class CropRecipe(
    val x: Float = 0f,
    val y: Float = 0f,
    val width: Float = 1f,
    val height: Float = 1f,
    val rotationDegrees: Float = 0f
)

@Serializable
data class DateStampRecipe(
    val enabled: Boolean = false,
    val format: String = "date_only",
    val color: String = "#FF7A18"
)

@Serializable
data class EditRecipe(
    val schemaVersion: Int = 1,
    val filmProfileId: String = "ccd-03",
    val filmStrength: Float = 1f,
    val filterId: String = "none",
    val photoMode: String = "none",
    val paletteId: String = "none",
    val aspectRatio: String = "4:3",
    val frameStyle: String = "none",
    val grainPreset: String? = null,
    val grainDensity: Float? = null,
    val adjustments: AdjustmentValues = AdjustmentValues(),
    val colorTreatment: ColorTreatmentRecipe? = null,
    val crop: CropRecipe? = null,
    val dateStamp: DateStampRecipe? = null,
    val mirrorSelfie: Boolean = false
)

@Serializable
data class ExifMetadata(
    val make: String? = null,
    val model: String? = null,
    val lensModel: String? = null,
    val focalLengthMm: Float? = null,
    val apertureFNumber: Float? = null,
    val exposureTimeSec: Float? = null,
    val shutterSpeedDisplay: String? = null,
    val iso: Int? = null,
    val exposureBiasEv: Float? = null,
    val whiteBalanceMode: String? = null,
    val flashFired: Boolean? = null,
    val dateTimeOriginal: String? = null,
    val title: String? = null,
    val caption: String? = null,
    val tags: List<String>? = null,
    val hasGpsData: Boolean? = null,
    val gpsStripped: Boolean? = null
)

object FilmProfileParser {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val ZERO_RGB = listOf(0f, 0f, 0f)
    private val ONE_RGB = listOf(1f, 1f, 1f)
    private val DEFAULT_HALATION_COLOR = listOf(1f, 0.32f, 0.12f)
    private val DEFAULT_LIGHT_LEAK_COLOR = listOf(1f, 0.45f, 0.15f)

    fun parseCatalog(jsonString: String): FilmProfileCatalog {
        val catalog = json.decodeFromString<FilmProfileCatalog>(jsonString)
        require(catalog.profiles.isNotEmpty()) { "Film profile catalog must not be empty" }
        catalog.profiles.forEach { profile ->
            require(profile.colorMatrix.size == 9) {
                "Profile ${profile.id} must have a 9-element row-major 3x3 colorMatrix"
            }
            require(profile.whiteBalance.size == 3) {
                "Profile ${profile.id} must have 3 whiteBalance channels"
            }
        }
        return catalog.copy(profiles = catalog.profiles.map(::normalize))
    }

    fun parseCameras(jsonString: String): CameraCatalog {
        val catalog = json.decodeFromString<CameraCatalog>(jsonString)
        return catalog.copy(looks = catalog.looks.map(::normalize), cameras = catalog.cameras.map(::normalize))
    }

    /**
     * Normalizes fixed-width color vectors so malformed custom JSON cannot trigger
     * index exceptions in the GL/CPU renderers. Missing channels fall back to the
     * engine defaults while extra channels are ignored.
     */
    fun normalize(profile: FilmProfile): FilmProfile {
        require(profile.colorMatrix.size == 9) {
            "Profile ${profile.id} must have a 9-element row-major 3x3 colorMatrix"
        }
        require(profile.whiteBalance.size == 3) {
            "Profile ${profile.id} must have 3 whiteBalance channels"
        }
        return profile.copy(
            halation = profile.halation.copy(
                color = normalizeRgb(profile.halation.color, DEFAULT_HALATION_COLOR)
            ),
            lightLeak = profile.lightLeak.copy(
                color = normalizeRgb(profile.lightLeak.color, DEFAULT_LIGHT_LEAK_COLOR),
                corner = profile.lightLeak.corner.coerceIn(0, 3)
            ),
            shadowTint = normalizeRgb(profile.shadowTint, ZERO_RGB),
            highlightTint = normalizeRgb(profile.highlightTint, ZERO_RGB),
            digital = profile.digital.copy(monoTint = normalizeRgb(profile.digital.monoTint, ONE_RGB))
        )
    }

    private fun normalizeRgb(values: List<Float>, defaults: List<Float>): List<Float> =
        List(3) { index -> values.getOrElse(index) { defaults[index] } }
}

object EditRecipeSerializer {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    fun encode(recipe: EditRecipe): String = json.encodeToString(recipe)

    fun decode(raw: String?): EditRecipe {
        if (raw.isNullOrBlank()) return EditRecipe()
        return runCatching { json.decodeFromString<EditRecipe>(raw) }
            .getOrDefault(EditRecipe())
    }

    fun encodeExif(exif: ExifMetadata): String = json.encodeToString(exif)

    fun decodeExif(raw: String?): ExifMetadata {
        if (raw.isNullOrBlank()) return ExifMetadata()
        return runCatching { json.decodeFromString<ExifMetadata>(raw) }
            .getOrDefault(ExifMetadata())
    }
}
