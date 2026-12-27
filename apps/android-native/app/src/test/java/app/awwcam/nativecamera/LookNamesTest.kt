package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.FilmProfileParser
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.components.lookCategoryLabel
import app.awwcam.nativecamera.ui.components.pictureId
import app.awwcam.nativecamera.ui.favouritesFirst
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LookNamesTest {

    private val looks: List<FilmProfile> = FilmProfileParser.parseCatalog(find("src/main/assets/film_profiles.json").readText()).profiles

    @Test
    fun `names are easy to read and keep their abbreviations`() {
        val names = looks.associate { it.id to it.displayName }
        assertEquals("Cool CCD", names["ccd-01"])
        assertEquals("Snap JPEG", names["ccd-06"])
        assertEquals("Tri-Mono 400", names["film-13"])
        assertEquals("Golden 70s", names["film-16"])
    }

    @Test
    fun `a look somebody saved keeps the name they gave it and borrows a picture`() {
        val own = looks.first().copy(id = "custom-1", name = "MY beach LOOK", isCustom = true, baseProfileId = "film-07")
        assertEquals("MY beach LOOK", own.displayName)
        assertEquals("film-07", own.pictureId)
    }

    @Test
    fun `every look has a picture and a readable category`() {
        val pictures = find("../../../packages/film-profiles/pictures/looks")
        (looks.map { it.pictureId } + "none").forEach { id ->
            assertTrue("no picture for $id", File(pictures, "$id.webp").isFile)
        }
        assertEquals("B&W", lookCategoryLabel("black-and-white"))
        assertEquals("Retro CCD", lookCategoryLabel("retro"))
        assertEquals("Vintage", lookCategoryLabel("vintage"))
    }

    @Test
    fun `favourites come first and everything else keeps its order`() {
        val ordered = favouritesFirst(looks, setOf("film-14", "ccd-05")).map { it.id }
        assertEquals(listOf("ccd-05", "film-14", "ccd-01", "ccd-02"), ordered.take(4))
        assertEquals(looks.size, ordered.size)
    }

    /** Tests run in the app folder in Gradle and one level higher in some editors. */
    private fun find(path: String): File =
        listOf(File(path), File("app", path)).firstOrNull { it.exists() }
            ?: error("Could not find $path from ${File(".").absolutePath}")
}
