package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.FilmProfileParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class FilmProfileParserTest {

    @Test
    fun `parses synced film_profiles json with all 18 profiles and 8 categories`() {
        val candidates = listOf(
            File("src/main/assets/film_profiles.json"),
            File("app/src/main/assets/film_profiles.json")
        )
        val assetFile = candidates.firstOrNull { it.exists() }
            ?: error("Could not locate src/main/assets/film_profiles.json from ${File(".").absolutePath}")

        val catalog = FilmProfileParser.parseCatalog(assetFile.readText())
        assertEquals(1, catalog.schemaVersion)
        assertEquals(18, catalog.profiles.size)

        val expectedCategories = setOf(
            "retro",
            "analog",
            "disposable",
            "vintage",
            "cinematic",
            "experimental",
            "black-and-white",
            "natural"
        )
        val actualCategories = catalog.profiles.map { it.category }.toSet()
        assertEquals(expectedCategories, actualCategories)

        // Verify distinct IDs and valid 3x3 row-major matrices
        assertEquals(18, catalog.profiles.map { it.id }.toSet().size)
        catalog.profiles.forEach { profile ->
            assertEquals(9, profile.colorMatrix.size)
            assertEquals(3, profile.whiteBalance.size)
            assertTrue(profile.supportedStages.isNotEmpty())
        }

        val triMono = catalog.profiles.first { it.id == "film-13" }
        val silver = catalog.profiles.first { it.id == "film-14" }
        val neon = catalog.profiles.first { it.id == "film-10" }
        val sunday = catalog.profiles.first { it.id == "film-07" }
        assertTrue(triMono.monochrome)
        assertTrue(silver.monochrome)
        assertFalse(sunday.monochrome)
        assertTrue(neon.halation.strength >= 0.7f)
    }
}
