package app.awwcam.nativecamera.ui

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.ui.camera.CameraScreen
import app.awwcam.nativecamera.ui.components.MessagePill
import app.awwcam.nativecamera.ui.gallery.GalleryScreen
import app.awwcam.nativecamera.ui.gallery.PhotoScreen
import app.awwcam.nativecamera.ui.procontrols.ControlLayoutEditorScreen
import app.awwcam.nativecamera.ui.settings.SettingsScreen
import app.awwcam.nativecamera.ui.theme.AwwcamTheme
import app.awwcam.nativecamera.ui.theme.DesignTokens

class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        // The app is always dark, so the status bar needs light icons even in light mode.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )

        setContent {
            AwwcamTheme {
                val navController = rememberNavController()
                var activeOsPermissionTarget by remember { mutableStateOf<AppPermission?>(null) }

                val permissionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestMultiplePermissions()
                ) { results ->
                    val target = activeOsPermissionTarget
                    activeOsPermissionTarget = null
                    if (target != null) {
                        viewModel.handleOsPermissionResult(target, results, this@MainActivity)
                    }
                }

                LaunchedEffect(Unit) {
                    viewModel.pendingOsPermissionRequest.collect { (permission, manifestPerms) ->
                        activeOsPermissionTarget = permission
                        permissionLauncher.launch(manifestPerms)
                    }
                }

                Box(Modifier.fillMaxSize().background(DesignTokens.Colors.BgCanvas)) {
                    NavHost(
                        navController = navController,
                        startDestination = "camera"
                    ) {
                        composable("camera") {
                            CameraScreen(
                                viewModel = viewModel,
                                onOpenPhoto = { photoId -> navController.navigate("photo/$photoId") },
                                onNavigateToGallery = { navController.navigate("gallery") },
                                onNavigateToSettings = { navController.navigate("settings") },
                                onNavigateToControlLayout = { navController.navigate("control_layout") }
                            )
                        }
                        composable("control_layout") {
                            ControlLayoutEditorScreen(
                                viewModel = viewModel,
                                onBack = { navController.popBackStack() }
                            )
                        }
                        composable("gallery") {
                            GalleryScreen(
                                viewModel = viewModel,
                                onBack = { navController.popBackStack() },
                                onOpenPhoto = { photoId -> navController.navigate("photo/$photoId") }
                            )
                        }
                        composable(
                            route = "photo/{photoId}",
                            arguments = listOf(navArgument("photoId") { type = NavType.StringType })
                        ) { backStackEntry ->
                            val photoId = backStackEntry.arguments?.getString("photoId") ?: return@composable
                            PhotoScreen(
                                photoId = photoId,
                                viewModel = viewModel,
                                onBack = { navController.popBackStack() },
                                // The photo is either on top of the gallery already or right behind the camera.
                                onOpenGallery = {
                                    if (!navController.popBackStack("gallery", inclusive = false)) {
                                        navController.navigate("gallery") { popUpTo("camera") }
                                    }
                                }
                            )
                        }
                        composable("settings") {
                            SettingsScreen(
                                viewModel = viewModel,
                                onBack = { navController.popBackStack() },
                                onOpenControlLayout = { navController.navigate("control_layout") }
                            )
                        }
                    }
                    StatusMessage(viewModel, Modifier.align(Alignment.TopCenter))
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        viewModel.onAppForegrounded(this)
    }

    override fun onPause() {
        super.onPause()
        viewModel.onAppBackgrounded()
    }
}

/** News such as "Saved to your gallery", on top of whichever screen is open. */
@Composable
private fun StatusMessage(viewModel: MainViewModel, modifier: Modifier = Modifier) {
    val message by viewModel.statusBanner.collectAsState()
    // Keeps the words on the pill while it fades away
    var lastMessage by remember { mutableStateOf("") }
    message?.let { lastMessage = it }
    AnimatedVisibility(
        visible = message != null,
        enter = fadeIn() + slideInVertically { -it },
        exit = fadeOut() + slideOutVertically { -it },
        modifier = modifier.statusBarsPadding().padding(top = 64.dp, start = 24.dp, end = 24.dp)
    ) {
        MessagePill(lastMessage, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
    }
}
