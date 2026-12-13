# Preserve Kotlin Serialization & Room & OkHttp
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @kotlinx.serialization.SerialName <fields>;
}
-keep class app.awwcam.nativecamera.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
