package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.AdjustmentValues
import app.awwcam.nativecamera.imaging.ColorTreatmentRecipe
import app.awwcam.nativecamera.imaging.CropRecipe
import app.awwcam.nativecamera.imaging.DateStampRecipe
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.imaging.ExifMetadata
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EditRecipeSerializationTest {

    @Test
    fun `round-trips EditRecipe and ExifMetadata cleanly`() {
        val recipe = EditRecipe(
            schemaVersion = 1,
            filmProfileId = "film-10",
            filmStrength = 0.85f,
            aspectRatio = "16:9",
            adjustments = AdjustmentValues(
                exposure = 0.45f,
                contrast = 12f,
                highlights = -25f,
                shadows = 30f,
                saturation = 15f,
                grain = 120f,
                vignette = 80f
            ),
            colorTreatment = ColorTreatmentRecipe(type = "none"),
            crop = CropRecipe(x = 0.05f, y = 0.05f, width = 0.9f, height = 0.9f),
            dateStamp = DateStampRecipe(enabled = true, format = "date_only", color = "#FF7A18"),
            mirrorSelfie = true
        )

        val json = EditRecipeSerializer.encode(recipe)
        val decoded = EditRecipeSerializer.decode(json)

        assertEquals(recipe.filmProfileId, decoded.filmProfileId)
        assertEquals(recipe.filmStrength, decoded.filmStrength, 0.0001f)
        assertEquals(recipe.aspectRatio, decoded.aspectRatio)
        assertEquals(recipe.adjustments.exposure, decoded.adjustments.exposure, 0.0001f)
        assertEquals(recipe.dateStamp?.enabled, decoded.dateStamp?.enabled)
        assertTrue(decoded.mirrorSelfie)

        val exif = ExifMetadata(
            make = "Google",
            model = "Pixel 9 Pro",
            focalLengthMm = 6.9f,
            apertureFNumber = 1.68f,
            iso = 400,
            shutterSpeedDisplay = "1/125",
            hasGpsData = false,
            gpsStripped = true
        )
        val decodedExif = EditRecipeSerializer.decodeExif(EditRecipeSerializer.encodeExif(exif))
        assertEquals("Pixel 9 Pro", decodedExif.model)
        assertEquals(400, decodedExif.iso)
        assertFalse(decodedExif.hasGpsData == true)
        assertTrue(decodedExif.gpsStripped == true)
    }

    @Test
    fun `falls back gracefully when decoding malformed recipe JSON`() {
        val fallback = EditRecipeSerializer.decode("{bad_json")
        assertEquals("ccd-03", fallback.filmProfileId)
        assertEquals(1f, fallback.filmStrength, 0.0001f)
    }
}
