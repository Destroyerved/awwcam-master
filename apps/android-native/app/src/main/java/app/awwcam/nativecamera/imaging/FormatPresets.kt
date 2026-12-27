package app.awwcam.nativecamera.imaging

/**
 * In-camera framing presets shared by the capture pipeline and the Pro
 * Controls UI. The numeric ratio is width / height; `null` means "do not
 * crop" (native sensor field of view).
 */
enum class FormatCategory(val title: String) {
    PHOTO("Photo"),
    PORTRAIT("Portrait"),
    CLASSIC_CINEMA("Classic Cinema"),
    IMAX("IMAX"),
    WIDE_CINEMA("Wide Cinema"),
    OTHER("Other")
}

data class FormatPreset(
    val id: String,
    val ratio: String,
    val name: String,
    val category: FormatCategory,
    val numericRatio: Float?,
    val description: String
)

object CameraFormats {
    val presets: List<FormatPreset> = listOf(
        // Photo
        FormatPreset("1:1", "1:1", "Square", FormatCategory.PHOTO, 1f, "Medium format 6x6 / Hasselblad square proportion"),
        FormatPreset("4:3", "4:3", "Classic Digicam", FormatCategory.PHOTO, 4f / 3f, "CCD sensor & Four Thirds ratio"),
        FormatPreset("5:4", "5:4", "Fine Art", FormatCategory.PHOTO, 5f / 4f, "Large format 8x10 & 4x5 sheet film"),
        FormatPreset("3:2", "3:2", "Photography", FormatCategory.PHOTO, 3f / 2f, "Standard 35mm film & full-frame capture"),
        FormatPreset("16:9", "16:9", "Modern Widescreen", FormatCategory.PHOTO, 16f / 9f, "High-definition display & video framing"),

        // Portrait
        FormatPreset("3:4", "3:4", "Portrait Classic", FormatCategory.PORTRAIT, 3f / 4f, "Vertical Digicam / Four Thirds framing"),
        FormatPreset("2:3", "2:3", "Vertical Photo", FormatCategory.PORTRAIT, 2f / 3f, "Vertical 35mm photography standard"),
        FormatPreset("4:5", "4:5", "Social", FormatCategory.PORTRAIT, 4f / 5f, "Instagram standard vertical feed crop"),
        FormatPreset("9:16", "9:16", "Full Vertical", FormatCategory.PORTRAIT, 9f / 16f, "Modern smartphone screen vertical framing"),

        // Classic cinema
        FormatPreset("1.33:1", "1.33:1", "Academy TV", FormatCategory.CLASSIC_CINEMA, 1.33f, "Standard definition 4:3 broadcast television"),
        FormatPreset("1.37:1", "1.37:1", "Academy", FormatCategory.CLASSIC_CINEMA, 1.37f, "Academy Ratio established by AMPAS in 1932"),
        FormatPreset("1.66:1", "1.66:1", "European Widescreen", FormatCategory.CLASSIC_CINEMA, 1.66f, "European theatrical widescreen standard"),
        FormatPreset("1.85:1", "1.85:1", "Flat Cinema", FormatCategory.CLASSIC_CINEMA, 1.85f, "US theatrical standard flat widescreen"),
        FormatPreset("2:1", "2:1", "Univisium", FormatCategory.CLASSIC_CINEMA, 2f, "Vittorio Storaro Univisium cinema format"),

        // IMAX (framing presets, not separate camera hardware)
        FormatPreset("1.43:1", "1.43:1", "IMAX Full Frame", FormatCategory.IMAX, 1.43f, "15/70mm IMAX framing preset - real center crop"),
        FormatPreset("1.90:1", "1.90:1", "IMAX Digital", FormatCategory.IMAX, 1.90f, "IMAX Digital framing preset - real center crop"),

        // Wide cinema
        FormatPreset("2.20:1", "2.20:1", "70mm", FormatCategory.WIDE_CINEMA, 2.20f, "Super Panavision 70 & Todd-AO standard"),
        FormatPreset("2.35:1", "2.35:1", "CinemaScope", FormatCategory.WIDE_CINEMA, 2.35f, "Classic 1950s-1970s anamorphic widescreen"),
        FormatPreset("2.39:1", "2.39:1", "Anamorphic", FormatCategory.WIDE_CINEMA, 2.39f, "Modern SMPTE theatrical anamorphic scope"),
        FormatPreset("2.55:1", "2.55:1", "Historical CinemaScope", FormatCategory.WIDE_CINEMA, 2.55f, "Original 1953 CinemaScope magnetic sound ratio"),
        FormatPreset("2.76:1", "2.76:1", "Ultra Panavision", FormatCategory.WIDE_CINEMA, 2.76f, "Ultra Panavision 70 (The Hateful Eight / Ben-Hur)"),
        FormatPreset("3:1", "3:1", "Panorama", FormatCategory.WIDE_CINEMA, 3f, "Ultra-wide panoramic strip format"),

        // Other
        FormatPreset("original", "Original", "Native Sensor", FormatCategory.OTHER, null, "Uncropped camera sensor field of view")
    )

    private val byId: Map<String, FormatPreset> = presets.associateBy { it.id }

    /** Everyday formats offered straight on the camera screen. */
    val quickPicks: List<String> = listOf("4:3", "3:2", "16:9", "1:1", "4:5")

    private val alwaysWide = setOf(
        FormatCategory.CLASSIC_CINEMA,
        FormatCategory.IMAX,
        FormatCategory.WIDE_CINEMA
    )

    fun preset(id: String): FormatPreset? = byId[id]

    fun categoryOf(id: String): FormatCategory? = byId[id]?.category

    /**
     * Returns the width/height crop ratio for a saved format. Unknown legacy
     * values keep the historical 4:3 behavior; "original" disables cropping.
     */
    fun cropRatioFor(aspectRatio: String): Float? {
        if (aspectRatio.equals("original", ignoreCase = true)) return null
        return parseRatio(aspectRatio) ?: (4f / 3f)
    }

    /**
     * Crop ratio for an upright scene. Photo formats turn with the phone, so 3:2
     * becomes 2:3 when it is held upright. Portrait formats are always tall and
     * cinema formats always wide, however the phone is held.
     */
    fun sceneCropRatio(aspectRatio: String, sceneIsPortrait: Boolean): Float? {
        val ratio = cropRatioFor(aspectRatio) ?: return null
        val turnsWithPhone = ratio > 1f && categoryOf(aspectRatio) !in alwaysWide
        return if (sceneIsPortrait && turnsWithPhone) 1f / ratio else ratio
    }

    fun parseRatio(raw: String): Float? {
        val value = raw.trim()
        if (value.isEmpty() || value.equals("original", ignoreCase = true)) return null

        byId[value]?.let { return it.numericRatio }

        val parts = value.split(":")
        if (parts.size == 2) {
            val width = parts[0].toFloatOrNull()
            val height = parts[1].toFloatOrNull()
            if (width != null && height != null && width > 0f && height > 0f) {
                return width / height
            }
        }
        return value.toFloatOrNull()?.takeIf { it > 0f }
    }

    fun readout(aspectRatio: String): String {
        val preset = byId[aspectRatio] ?: return aspectRatio
        return if (preset.id == "original") "NATIVE" else preset.ratio
    }

    /**
     * Compact label for control chips and headers. IMAX presets stay visibly
     * tagged as IMAX so they are not mistaken for generic widescreen crops.
     */
    fun chipLabel(aspectRatio: String): String {
        val preset = byId[aspectRatio] ?: return aspectRatio
        return when {
            preset.id == "original" -> "NATIVE"
            preset.category == FormatCategory.IMAX -> "IMAX ${preset.ratio.removeSuffix(":1")}"
            else -> preset.ratio
        }
    }

    fun label(aspectRatio: String): String {
        val preset = byId[aspectRatio] ?: return aspectRatio
        return "${preset.ratio} ${preset.name}"
    }

    /**
     * Film profiles carry a native default format, which a film brings along until
     * the user picks a format. From then on changing films never changes the format.
     * A format that differs from the previous film's default must have been picked too.
     */
    fun aspectRatioForFilmChange(
        currentAspectRatio: String,
        chosenByUser: Boolean,
        previousFilmFormat: String?,
        nextFilmFormat: String
    ): String {
        val picked = chosenByUser ||
            (previousFilmFormat != null && currentAspectRatio != previousFilmFormat)
        return if (picked) currentAspectRatio else nextFilmFormat
    }
}
