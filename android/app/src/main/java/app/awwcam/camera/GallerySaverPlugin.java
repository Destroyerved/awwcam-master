package app.awwcam.camera;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Saves photos to the shared Pictures/Awwcam folder, so they show up in every gallery app and
 * stay on the phone when Awwcam is uninstalled. Android 10+ needs no permission for this;
 * Android 7–9 asks for storage access the first time.
 */
@CapacitorPlugin(
    name = "AwwcamGallery",
    permissions = { @Permission(alias = GallerySaverPlugin.STORAGE, strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }) }
)
public class GallerySaverPlugin extends Plugin {

    static final String STORAGE = "storage";
    private static final String ALBUM = "Awwcam";

    @PluginMethod
    public void savePhoto(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState(STORAGE) != PermissionState.GRANTED) {
            requestPermissionForAlias(STORAGE, call, "storagePermissionCallback");
            return;
        }
        save(call);
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        if (getPermissionState(STORAGE) == PermissionState.GRANTED) {
            getBridge().execute(() -> save(call));
        } else {
            call.reject("Storage permission was denied", "PERMISSION_DENIED");
        }
    }

    private void save(PluginCall call) {
        String data = call.getString("data");
        String fileName = call.getString("fileName");
        String mimeType = call.getString("mimeType", "image/jpeg");
        if (data == null || fileName == null || fileName.contains("/")) {
            call.reject("data and a plain fileName are required");
            return;
        }

        byte[] bytes;
        try {
            bytes = Base64.decode(data, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Photo data is not valid base64", e);
            return;
        }

        try {
            Uri uri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? saveWithMediaStore(bytes, fileName, mimeType)
                : saveToPublicPictures(bytes, fileName, mimeType);
            JSObject result = new JSObject();
            result.put("uri", uri.toString());
            call.resolve(result);
        } catch (IOException e) {
            call.reject("Could not save the photo: " + e.getMessage(), e);
        }
    }

    private Uri saveWithMediaStore(byte[] bytes, String fileName, String mimeType) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
        values.put(MediaStore.Images.Media.MIME_TYPE, mimeType);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + File.separator + ALBUM);
        values.put(MediaStore.Images.Media.IS_PENDING, 1);

        Uri item = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (item == null) throw new IOException("the gallery refused a new photo");

        try (OutputStream out = resolver.openOutputStream(item)) {
            if (out == null) throw new IOException("could not open the new photo for writing");
            out.write(bytes);
        } catch (IOException e) {
            resolver.delete(item, null, null);
            throw e;
        }

        values.clear();
        values.put(MediaStore.Images.Media.IS_PENDING, 0);
        resolver.update(item, values, null, null);
        return item;
    }

    @SuppressWarnings("deprecation") // The public Pictures folder is the documented location before Android 10
    private Uri saveToPublicPictures(byte[] bytes, String fileName, String mimeType) throws IOException {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("could not create " + dir);

        File file = uniqueFile(dir, fileName);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { file.getAbsolutePath() }, new String[] { mimeType }, null);
        return Uri.fromFile(file);
    }

    private static File uniqueFile(File dir, String fileName) {
        File file = new File(dir, fileName);
        int dot = fileName.lastIndexOf('.');
        String base = dot > 0 ? fileName.substring(0, dot) : fileName;
        String extension = dot > 0 ? fileName.substring(dot) : "";
        for (int n = 1; file.exists(); n++) {
            file = new File(dir, base + "-" + n + extension);
        }
        return file;
    }
}
