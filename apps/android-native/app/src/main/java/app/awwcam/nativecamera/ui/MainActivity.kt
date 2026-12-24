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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.ui.camera.CameraScreen
import app.awwcam.nativecamera.ui.gallery.GalleryScreen
import app.awwcam.nativecamera.ui.gallery.PhotoDetailEditorScreen
import app.awwcam.nativecamera.ui.procontrols.ControlLayoutEditorScreen
import app.awwcam.nativecamera.ui.settings.SettingsScreen
import app.awwcam.nativecamera.ui.theme.AwwcamTheme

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

                NavHost(
                    navController = navController,
                    startDestination = "camera"
                ) {
                    composable("camera") {
                        CameraScreen(
                            viewModel = viewModel,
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
                        PhotoDetailEditorScreen(
                            photoId = photoId,
                            viewModel = viewModel,
                            onBack = { navController.popBackStack() }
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
