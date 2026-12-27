package app.awwcam.nativecamera

import app.awwcam.nativecamera.data.isServerAddress
import app.awwcam.nativecamera.data.tidyServerAddress
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerAddressTest {
    @Test
    fun `an address works however it is typed`() {
        val same = listOf(
            "photos.example.com",
            " photos.example.com/ ",
            "https://photos.example.com",
            "https://photos.example.com/api",
            "https://photos.example.com/api/"
        )
        same.forEach { assertEquals(it, "https://photos.example.com", tidyServerAddress(it)) }
        assertEquals("http://10.0.2.2:3000", tidyServerAddress("http://10.0.2.2:3000/"))
        assertEquals("", tidyServerAddress("  "))
    }

    @Test
    fun `text that is no address is noticed before a request is made with it`() {
        assertTrue(isServerAddress(tidyServerAddress("photos.example.com:8443")))
        assertFalse(isServerAddress(tidyServerAddress("my photo server")))
        assertFalse(isServerAddress(tidyServerAddress("ftp://photos.example.com")))
        assertFalse(isServerAddress(""))
    }
}
