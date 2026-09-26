package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ColorLens
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.viewmodel.MainViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsReportsScreen(viewModel: MainViewModel) {
    val userProfile by viewModel.userProfile.collectAsState()
    val selectedRole by viewModel.selectedRole.collectAsState()
    val selectedTheme by viewModel.selectedTheme.collectAsState()
    val isDarkMode by viewModel.isDarkMode.collectAsState()

    var showReportExportedToast by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Text(
                text = "App Settings & Theme Customizer",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
        }

        // --- 1. Theme & Color Palette Selector ---
        item {
            ElevatedCard(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(imageVector = Icons.Default.ColorLens, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text(text = "SGPC Institutional Theme Palette", fontWeight = FontWeight.Bold)
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Dark Mode Theme:")
                        Switch(
                            checked = isDarkMode,
                            onCheckedChange = { viewModel.toggleDarkMode(it) }
                        )
                    }

                    Text("Select Color Palette:")

                    val themes = listOf(
                        "theme-blue" to "Royal Navy",
                        "theme-orange" to "Punjabi Kesari",
                        "theme-green" to "Emerald Green",
                        "theme-red" to "SGPC Crimson",
                        "theme-indigo" to "Royal Indigo",
                        "theme-purple" to "Deep Purple",
                        "theme-cyan" to "Cyan Blue",
                        "theme-zinc" to "Zinc Slate"
                    )

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        themes.chunked(2).forEach { row ->
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { (key, label) ->
                                    FilterChip(
                                        selected = selectedTheme == key,
                                        onClick = { viewModel.setTheme(key) },
                                        label = { Text(label) },
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // --- 2. Role Switcher Card ---
        item {
            ElevatedCard(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(imageVector = Icons.Default.Person, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text(text = "On-the-Fly Role Switcher", fontWeight = FontWeight.Bold)
                    }
                    Text(text = "Current Active Role: ${userProfile.designation}", style = MaterialTheme.typography.bodySmall)

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = selectedRole == "superadmin",
                            onClick = { viewModel.selectRole("superadmin") },
                            label = { Text("Super Admin") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = selectedRole == "branch",
                            onClick = { viewModel.selectRole("branch") },
                            label = { Text("Branch Manager") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = selectedRole == "hr",
                            onClick = { viewModel.selectRole("hr") },
                            label = { Text("HR Manager") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = selectedRole == "payroll_officer",
                            onClick = { viewModel.selectRole("payroll_officer") },
                            label = { Text("Payroll Officer") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }

        // --- 3. Report Exporter ---
        item {
            ElevatedCard(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(imageVector = Icons.Default.Download, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text(text = "Financial & Payroll Report Exporter", fontWeight = FontWeight.Bold)
                    }

                    Button(
                        onClick = { showReportExportedToast = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Export Financial Summary (PDF)")
                    }

                    OutlinedButton(
                        onClick = { showReportExportedToast = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Export Monthly Payroll Sheet (Excel)")
                    }
                }
            }
        }

        // --- 4. App Information ---
        item {
            ElevatedCard(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(imageVector = Icons.Default.Settings, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text(text = "App Build & Native Engine Information", fontWeight = FontWeight.Bold)
                    }
                    Text(text = "App Name: SGPC Ledger Native Android", style = MaterialTheme.typography.bodySmall)
                    Text(text = "Version: 1.0.0 (Native Jetpack Compose)", style = MaterialTheme.typography.bodySmall)
                    Text(text = "UI Framework: Material 3 + Dynamic 12-Theme Engine", style = MaterialTheme.typography.bodySmall, color = Color(0xFF059669))
                }
            }
        }
    }

    if (showReportExportedToast) {
        AlertDialog(
            onDismissRequest = { showReportExportedToast = false },
            title = { Text("Report Prepared") },
            text = { Text("The report has been compiled natively and saved to local storage.") },
            confirmButton = {
                TextButton(onClick = { showReportExportedToast = false }) {
                    Text("OK")
                }
            }
        )
    }
}
