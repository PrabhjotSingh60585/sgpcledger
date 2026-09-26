package com.sgpcledger.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// SGPC Primary Brand Palette
val SgpcGold = Color(0xFFD4AF37)
val SgpcNavy = Color(0xFF0F172A)
val SgpcEmerald = Color(0xFF047857)
val SgpcSaffron = Color(0xFFD97706)
val SgpcCrimson = Color(0xFF991B1B)
val SgpcIndigo = Color(0xFF4338CA)
val SgpcPurple = Color(0xFF6B21A8)
val SgpcCyan = Color(0xFF0891B2)
val SgpcZinc = Color(0xFF27272A)

fun getThemeColorScheme(themeName: String, isDark: Boolean): ColorScheme {
    val (primary, secondary) = when (themeName) {
        "theme-green", "theme-emerald" -> SgpcEmerald to SgpcSaffron
        "theme-orange", "theme-amber" -> SgpcSaffron to SgpcGold
        "theme-red", "theme-rose" -> SgpcCrimson to SgpcGold
        "theme-indigo", "theme-slate" -> SgpcIndigo to SgpcEmerald
        "theme-purple" -> SgpcPurple to SgpcSaffron
        "theme-cyan" -> SgpcCyan to SgpcGold
        "theme-zinc" -> SgpcZinc to SgpcGold
        else -> SgpcNavy to SgpcGold // theme-blue default
    }

    return if (isDark) {
        darkColorScheme(
            primary = primary,
            onPrimary = Color.White,
            primaryContainer = primary.copy(alpha = 0.3f),
            onPrimaryContainer = Color.White,
            secondary = secondary,
            onSecondary = Color.Black,
            background = Color(0xFF0F172A),
            surface = Color(0xFF1E293B),
            onBackground = Color.White,
            onSurface = Color.White
        )
    } else {
        lightColorScheme(
            primary = primary,
            onPrimary = Color.White,
            primaryContainer = primary.copy(alpha = 0.12f),
            onPrimaryContainer = primary,
            secondary = secondary,
            onSecondary = Color.White,
            secondaryContainer = secondary.copy(alpha = 0.15f),
            onSecondaryContainer = Color(0xFF78350F),
            background = Color(0xFFF8FAFC),
            surface = Color.White,
            onBackground = Color(0xFF0F172A),
            onSurface = Color(0xFF0F172A)
        )
    }
}

@Composable
fun SgpcTheme(
    themeName: String = "theme-blue",
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = getThemeColorScheme(themeName, darkTheme)

    MaterialTheme(
        colorScheme = colorScheme,
        content = content
    )
}
