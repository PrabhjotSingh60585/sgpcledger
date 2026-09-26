package com.sgpcledger.app.viewmodel

import androidx.lifecycle.ViewModel
import com.sgpcledger.app.data.Branch
import com.sgpcledger.app.data.SgpcRepository
import com.sgpcledger.app.data.UserProfile
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class MainViewModel : ViewModel() {

    val repository = SgpcRepository

    private val _userProfile = MutableStateFlow(UserProfile())
    val userProfile: StateFlow<UserProfile> = _userProfile.asStateFlow()

    private val _selectedRole = MutableStateFlow("superadmin")
    val selectedRole: StateFlow<String> = _selectedRole.asStateFlow()

    private val _selectedBranch = MutableStateFlow("BR-MAIN")
    val selectedBranch: StateFlow<String> = _selectedBranch.asStateFlow()

    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _selectedTheme = MutableStateFlow("theme-blue")
    val selectedTheme: StateFlow<String> = _selectedTheme.asStateFlow()

    private val _isDarkMode = MutableStateFlow(false)
    val isDarkMode: StateFlow<Boolean> = _isDarkMode.asStateFlow()

    fun updateSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun selectRole(role: String) {
        _selectedRole.value = role
        _userProfile.value = _userProfile.value.copy(
            role = role,
            designation = when (role) {
                "superadmin" -> "Super Admin / Secretary"
                "branch" -> "Branch In-Charge Manager"
                "hr" -> "Chief HR Officer"
                "payroll_officer" -> "Payroll & Accounts Officer"
                else -> "Staff Member"
            }
        )
    }

    fun selectBranch(branchId: String) {
        _selectedBranch.value = branchId
        val branchObj = repository.branches.value.find { it.branchId == branchId }
        _userProfile.value = _userProfile.value.copy(
            branchId = branchId,
            branchName = branchObj?.branchName ?: "Selected Branch"
        )
    }

    fun setTheme(theme: String) {
        _selectedTheme.value = theme
    }

    fun toggleDarkMode(enabled: Boolean) {
        _isDarkMode.value = enabled
    }
}
