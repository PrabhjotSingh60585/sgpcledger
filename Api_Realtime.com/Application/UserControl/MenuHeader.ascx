<%@ Control Language="C#" AutoEventWireup="true" CodeFile="MenuHeader.ascx.cs" Inherits="UserControl_MenuHeader" %>
<div class="main-content">
<%--<aside class="sidebar-menu vertical-sidebar">--%>
 <aside class="sidebar-menu  horizontal-sidebar">
        <input type="checkbox" role="switch" id="checkbox-input" class="checkbox-input sidebar-checkbox" checked />
        <nav>
            <div class="sidebar-inner-content">
        <%--    <div class="d-flex logo-content">
                <div class="logo"><img src="images/logo.png" alt="Realtime Logo" /></div>
               <div class="sidebar__toggle-container"> 
                   <label tabindex="0" for="checkbox-input" id="label-for-checkbox-input" class="nav__toggle"> <span class="toggle--icons" aria-hidden="true"> <svg width="24" height="24" viewBox="0 0 24 24" class="toggle-svg-icon toggle--open">
                     <path d="M3 5a1 1 0 1 0 0 2h18a1 1 0 1 0 0-2zM2 12a1 1 0 0 1 1-1h18a1 1 0 1 1 0 2H3a1 1 0 0 1-1-1M2 18a1 1 0 0 1 1-1h18a1 1 0 1 1 0 2H3a1 1 0 0 1-1-1"> </path>
                    </svg> </span> </label>
               </div>
            </div>--%>
            <div class="sidebar__wrapper">
         <ul class="main-menu">
    <li class="active">
        <a href="Home.aspx"><i class="fas fa-th-large"></i><span>Dashboard</span></a>
    </li>

              <li class="has-sub">
        <a href="#"><i class="fas fa-file-alt"></i><span>File</span></a>
         <ul class="submenu">
            <li id="li1" runat="server" ><a href="ERP_Employee.aspx"><i class="fas fa-user"></i> Employee List</a></li>
        </ul>
    </li>
    <li class="has-sub">
        <a href="#"><i class="fas fa-desktop"></i><span>Device Setup</span></a>
         <ul class="submenu">
            <li id="liMachineList" runat="server" ><a href="ERP_MachineList.aspx"><i class="fas fa-microchip"></i> Add Edit Machine</a></li>
            <li id="liDeviceselectionH" runat="server"  ><a href="ERP_UserManagement.aspx"><i class="fas fa-server"></i> Hardware Setup</a></li>
        </ul>
    </li>
   
 
    <li class="has-sub">
        <a href="#"><i class="fas fa-download"></i><span>Data Download</span></a>
        <ul class="submenu">
            <li id="liDeviceselectionD"  runat="server"  ><a href="ERP_AttendanceLog.aspx"><i class="fas fa-download"></i> Download Logs from Device</a></li>
                 
            <li id="liParallelData" runat="server"  visible="false"  ><a href="ERP_Parallel_Data.aspx"><i class="fas fa-file-upload"></i> Parallel Data Export In ERP</a></li>           
            <li id="liThirdPartyApi" runat="server" ><a href="ERP_Third_PartyApi.aspx"><i class="fas fa-link"></i> Third-party API Integration</a></li>
        </ul>
    </li>
    
   
   
    <li class="has-sub">
        <a href="#"><i class="fas fa-user-cog"></i><span>Admin</span></a>
         <ul class="submenu">
           
            <li id="liChangepwd" runat="server"  ><a href="ERP_Changepwd.aspx"><i class="fas fa-key"></i> Change Password</a></li>
         
        </ul>
    </li>
    <%--<li>
        <a href="#"><i class="fas fa-video"></i><span>Help Videos</span></a>
    </li>--%>
</ul>
          </div>
         </div>
        </nav>
    </aside>
    <div class="right-content">
            <div class="navbar-container">
            <nav class="navbar navbar-expand-lg navbar-custom px-3">
              <div class="text-center d-flex align-items-center gap-2">
              <div class="d-flex align-items-center">
            <div class="toggle-top-bar">
            <input type="checkbox" role="switch" id="checkbox-input-2" class="checkbox-input sidebar-checkbox" checked />
              <div class="sidebar__toggle-container"> 
            <label tabindex="0" for="checkbox-input-2" id="label-for-checkbox-input-2" class="nav__toggle"> <span class="toggle--icons" aria-hidden="true"> <svg width="24" height="24" viewBox="0 0 24 24" class="toggle-svg-icon toggle--open">
            <path d="M3 5a1 1 0 1 0 0 2h18a1 1 0 1 0 0-2zM2 12a1 1 0 0 1 1-1h18a1 1 0 1 1 0 2H3a1 1 0 0 1-1-1M2 18a1 1 0 0 1 1-1h18a1 1 0 1 1 0 2H3a1 1 0 0 1-1-1"> </path>
            </svg> </span> </label></div>
              </div>
                 <div class="logo"><img src="images/logo.png" alt="Realtime Logo" class="horizontal-logo" /></div>
                <%--<span>unicode1212</span>--%>
               <div> <span class="license-badge"   runat="server"> <asp:Label ID="Lblsub" runat="server" /></span></div>
              </div>
               </div>
            <div class="d-flex align-items-center justify-content-between">
           <div class="d-flex me-3">
          <div class="search-box">
            <input class="form-control form-control-sm" type="search" placeholder="Search" />
             
          </div>
          <div>
         
       
        <a href="Default.aspx" class="icon-btn"  data-toggle="tooltip" data-placement="top" title="Logout">
         <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-box-arrow-right" viewBox="0 0 16 16">
          <path fill-rule="evenodd" d="M10 12.5a.5.5 0 0 1-.5.5h-8a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 .5.5v2a.5.5 0 0 0 1 0v-2A1.5 1.5 0 0 0 9.5 2h-8A1.5 1.5 0 0 0 0 3.5v9A1.5 1.5 0 0 0 1.5 14h8a1.5 1.5 0 0 0 1.5-1.5v-2a.5.5 0 0 0-1 0z"/>
          <path fill-rule="evenodd" d="M15.854 8.354a.5.5 0 0 0 0-.708l-3-3a.5.5 0 0 0-.708.708L14.293 7.5H5.5a.5.5 0 0 0 0 1h8.793l-2.147 2.146a.5.5 0 0 0 .708.708z"/>
        </svg>
        </a>
         </div>
      </div>
    </nav>
    </div>
    </div>
</div>
<script src="../Js_new/all.min.js"></script>
<script>
    document.addEventListener("DOMContentLoaded", function () {
        const checkbox = document.getElementById("checkbox-input");
        const body = document.body;
        const sidebar = document.querySelector(".sidebar-menu");

        function toggleSidebarClass() {
            if (checkbox.checked) {
                body.classList.remove("sidebar-closed");
            } else {
                body.classList.add("sidebar-closed");
            }
        }

        // 🔹 Check if sidebar is horizontal
        function checkSidebarMode() {
            if (sidebar && sidebar.classList.contains("horizontal-sidebar")) {
                body.classList.add("sidebar-horizontal");
            } else {
                body.classList.remove("sidebar-horizontal");
            }
        }

        // Initial load
        toggleSidebarClass();
        checkSidebarMode();

        // On toggle change
        checkbox.addEventListener("change", toggleSidebarClass);
    });
    document.addEventListener("DOMContentLoaded", function () {
        const checkbox = document.getElementById("checkbox-input-2");
        const body = document.body;
        const sidebar = document.querySelector(".sidebar-menu");

        function toggleSidebarClass() {
            if (checkbox.checked) {
                body.classList.remove("sidebar-closed");
            } else {
                body.classList.add("sidebar-closed");
            }
        }

        // 🔹 Check if sidebar is horizontal
        function checkSidebarMode() {
            if (sidebar && sidebar.classList.contains("horizontal-sidebar")) {
                body.classList.add("sidebar-horizontal");
            } else {
                body.classList.remove("sidebar-horizontal");
            }
        }

        // Initial load
        toggleSidebarClass();
        checkSidebarMode();

        // On toggle change
        checkbox.addEventListener("change", toggleSidebarClass);
    });

</script>

