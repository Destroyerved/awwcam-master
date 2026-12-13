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
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Saves photos to the shared Pictures/Awwcam folder and videos to Movies/Awwcam, so they show up
 * in every gallery app and stay on the phone when Awwcam is uninstalled. Android 10+ needs no
 * permission for this; Android 7–9 asks for storage access the first time.
 *
 * Videos are too big to cross the bridge in one call, so they arrive in pieces: beginVideo opens
 * a temporary file, appendVideo adds base64 chunks in order, finishVideo publishes it.
 */
@CapacitorPlugin(
    name = "AwwcamGallery",
    permissions = { @Permission(alias = GallerySaverPlugin.STORAGE, strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }) }
)
public class GallerySaverPlugin extends Plugin {

    static final String STORAGE = "storage";
    private static final String ALBUM = "Awwcam";

    /** Videos being received, by id: the temporary file and its open stream */
    private final Map<String, PendingVideo> pendingVideos = new HashMap<>();

    private static final class PendingVideo {
        final File file;
        final FileOutputStream out;
        final String fileName;
        final String mimeType;

        PendingVideo(File file, FileOutputStream out, String fileName, String mimeType) {
            this.file = file;
            this.out = out;
            this.fileName = fileName;
            this.mimeType = mimeType;
        }
    }

    @PluginMethod
    public void savePhoto(PluginCall call) {
        if (needsStoragePermission()) {
            requestPermissionForAlias(STORAGE, call, "storagePermissionCallback");
            return;
        }
        save(call);
    }

    @PluginMethod
    public void beginVideo(PluginCall call) {
        if (needsStoragePermission()) {
            requestPermissionForAlias(STORAGE, call, "storagePermissionCallback");
            return;
        }
        begin(call);
    }

    @PluginMethod
    public void appendVideo(PluginCall call) {
        PendingVideo video = pendingVideos.get(call.getString("id", ""));
        String data = call.getString("data");
        if (video == null || data == null) {
            call.reject("Unknown video or missing data");
            return;
        }
        try {
            video.out.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (IllegalArgumentException | IOException e) {
            discard(call.getString("id"));
            call.reject("Could not write the video: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void finishVideo(PluginCall call) {
        String id = call.getString("id", "");
        PendingVideo video = pendingVideos.remove(id);
        if (video == null) {
            call.reject("Unknown video");
            return;
        }
        try {
            video.out.close();
            Uri uri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? publishVideoWithMediaStore(video)
                : publishVideoToPublicMovies(video);
            JSObject result = new JSObject();
            result.put("uri", uri.toString());
            call.resolve(result);
        } catch (IOException e) {
            call.reject("Could not save the video: " + e.getMessage(), e);
        } finally {
            //noinspection ResultOfMethodCallIgnored
            video.file.delete();
        }
    }

    @PluginMethod
    public void abortVideo(PluginCall call) {
        discard(call.getString("id", ""));
        call.resolve();
    }

    private boolean needsStoragePermission() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState(STORAGE) != PermissionState.GRANTED;
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        if (getPermissionState(STORAGE) == PermissionState.GRANTED) {
            if ("beginVideo".equals(call.getMethodName())) {
                getBridge().execute(() -> begin(call));
            } else {
                getBridge().execute(() -> save(call));
            }
        } else {
            call.reject("Storage permission was denied", "PERMISSION_DENIED");
        }
    }

    private void begin(PluginCall call) {
        String fileName = call.getString("fileName");
        String mimeType = call.getString("mimeType", "video/mp4");
        if (fileName == null || fileName.contains("/")) {
            call.reject("a plain fileName is required");
            return;
        }
        try {
            File file = File.createTempFile("awwcam-video-", ".part", getContext().getCacheDir());
            String id = UUID.randomUUID().toString();
            pendingVideos.put(id, new PendingVideo(file, new FileOutputStream(file), fileName, mimeType));
            JSObject result = new JSObject();
            result.put("id", id);
            call.resolve(result);
        } catch (IOException e) {
            call.reject("Could not start saving the video: " + e.getMessage(), e);
        }
    }

    private void discard(String id) {
        PendingVideo video = pendingVideos.remove(id);
        if (video == null) return;
        try {
            video.out.close();
        } catch (IOException ignored) {
            // Deleting it below is all that matters
        }
        //noinspection ResultOfMethodCallIgnored
        video.file.delete();
    }

    private Uri publishVideoWithMediaStore(PendingVideo video) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Video.Media.DISPLAY_NAME, video.fileName);
        values.put(MediaStore.Video.Media.MIME_TYPE, video.mimeType);
        values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + File.separator + ALBUM);
        values.put(MediaStore.Video.Media.IS_PENDING, 1);

        Uri item = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (item == null) throw new IOException("the gallery refused a new video");

        try (OutputStream out = resolver.openOutputStream(item); InputStream in = new FileInputStream(video.file)) {
            if (out == null) throw new IOException("could not open the new video for writing");
            copy(in, out);
        } catch (IOException e) {
            resolver.delete(item, null, null);
            throw e;
        }

        values.clear();
        values.put(MediaStore.Video.Media.IS_PENDING, 0);
        resolver.update(item, values, null, null);
        return item;
    }

    @SuppressWarnings("deprecation") // The public Movies folder is the documented location before Android 10
    private Uri publishVideoToPublicMovies(PendingVideo video) throws IOException {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), ALBUM);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("could not create " + dir);

        File file = uniqueFile(dir, video.fileName);
        try (InputStream in = new FileInputStream(video.file); OutputStream out = new FileOutputStream(file)) {
            copy(in, out);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { file.getAbsolutePath() }, new String[] { video.mimeType }, null);
        return Uri.fromFile(file);
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[256 * 1024];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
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
