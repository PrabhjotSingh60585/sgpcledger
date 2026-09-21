<%@ page language="C#" autoeventwireup="true" inherits="ERP_Parallel_Data, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Update Database</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />   
    <link href="css_new/bootstrap-icons.min.css" rel="stylesheet" />
    <style>
        .animated-db {
    width: 100px;
    animation: float 2s ease-in-out infinite;
}

    input[type="checkbox"] {
    margin-top: 10px;
}

    input[type="checkbox"] {
    margin-top: 0 !important;
}

    .row.main-container-form.bottom-form > .col-lg-3 {
       margin-bottom: 20px;
    }

@keyframes float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-10px); }
}
    </style>
</head>
<body>
    <div class="right-content">
    <form id="form1" runat="server">
        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />
        <!-- Page Content -->
        <div class="main-panel">
           <div class="content">
            <div class="container-fluid" id="uploadfromusb" runat="server">
                <div class="dash-pane2">
                    <div class="card custom-card ">
                        <div class="card-header card-header-warning">
                            <div class="row">
                                <div class="col-xl-6 col-lg-6 col-md-6 col-12">
                                     <h4 class="card-title"><i class="fa fa-edit fa-fw"></i>&nbsp;<asp:Label ID="lblUploadFromUSB" runat="server" Text="Parallel Data Export Setting ( Third party payroll integration to Realtime Cloud Platform)"></asp:Label></h4>
                                </div>
                                    <div class="col-xl-6 col-lg-6 col-md-6 col-12">
                             <div class="bottomBtns mt-15 d-flex justify-content-end gap-2">
                                    <asp:Button ID="cmdsave" runat="server" Text="Test Connection"  
                                        type="button" class="btn btn-danger"
                                        Width="160px" OnClick="cmdsave_Click1" />
                                     <asp:Button ID="Button1" runat="server" Text="Save"  
                                        type="button" class="btn btn-danger mr-20"
                                        Width="120px" OnClick="Button1_Click2" />

                                    <asp:Button ID="cmdcancel" runat="server" type="button" Text="Close"
                                          class="btn btn-outline-danger" Width="120px" OnClick="cmdcancel_Click2" />
                                </div>
                                 </div>
                                </div>
                        </div>
                        <div class="card-body main-container-form">
                  <div class="row mb-3">
  <!-- Database Type -->
  <div class="col-xl-3 col-lg-3 col-md-6 col-12">
     <span>DataBase Type</span> 
      <asp:DropDownList ID="CBODatabasetype"     runat="server"  CssClass="form-control" >
      <asp:ListItem>SQL SERVER</asp:ListItem>
      <asp:ListItem>ORACLE</asp:ListItem>
      <asp:ListItem>MYSQL</asp:ListItem>
    </asp:DropDownList>
  </div>

  <!-- Port Number -->
  <div class="col-xl-3 col-lg-3 col-md-6 col-12">
   <span> Port No (If Required) </span>
      <asp:TextBox ID="txtportno" runat="server" CssClass="form-control" MaxLength="255"></asp:TextBox>
 
  </div>

  <!-- Server Name -->
   <div class="col-xl-3 col-lg-3 col-md-6 col-12">
  <span>  Server Name / Host Name </span> 
     <asp:TextBox ID="txtserverName" runat="server"  CssClass="form-control" MaxLength="155"></asp:TextBox>
  </div>


    <div class="col-xl-3 col-lg-3 col-md-6 col-12">
   <span> Database/Service Name </span>
    <asp:TextBox ID="txtdatabasename" runat="server"  CssClass="form-control" MaxLength="155"></asp:TextBox>
  </div>

 <div class="col-xl-3 col-lg-3 col-md-6 col-12">
    <span> User Name  </span>
     <asp:TextBox ID="txtusername" runat="server"  CssClass="form-control" MaxLength="155"></asp:TextBox>
  </div>

  <div class="col-xl-3 col-lg-3 col-md-6 col-12">
  <span>Password</span>  
    <asp:TextBox ID="txtpwd" runat="server" MaxLength="155"  CssClass="form-control"></asp:TextBox>
  </div>

</div>

                        
<div class="hr-label mb-2">
 <div class="col-xl-12 col-lg-12 col-md-6 col-12">
       <h2 class="my-4 sub-heading">
       Erp Table Mapping Parameters Fields. </h2>
     <div class="row">
      <div class="col-xl-3 col-lg-3 col-md-6 col-12">
        <asp:CheckBox ID="Chk_ActiveParallelDB"   runat="server" Font-Bold="True" />
          <span>Active Parallel Database Export</span>
      <div><span>Table Name</span></div>

          <asp:TextBox ID="TxtTableName" Width="100%" runat="server" MaxLength="155"  CssClass="form-control"></asp:TextBox>
  </div>
  <div class="col-xl-9 col-lg-9 col-md-6 col-12">
      <div class="d-flex justify-content-end" style="width:150px">
 <asp:Button ID="BtnViewError" runat="server" Text="View Error Logs"  
                                        type="button" class="btn btn-danger mr-20 w-100" 
                                        Width="120px" OnClick="BtnViewError_Click"  /></div>
  </div>
 </div>
   </div> 
   </div>
   <div class="row main-container-form bottom-form">
  <div class="col-lg-3 col-md-6 col-sm-12">
      <div class="d-flex align-items-center justify-content-between mb-1">
          <div class="d-flex align-items-end">
               <asp:CheckBox ID="Chk_IsuploadEmpcode"   runat="server" />
                <span class="mb-0 mt-1">For Use Employee Code</span>
         </div>
         <asp:CheckBox ID="chktxtempcode" Height="25px"  runat="server" Font-Size="Larger"  />
        </div>
      <asp:TextBox ID="txtempcode" runat="server" Text="BiometricID" CssClass="form-control" MaxLength="155"></asp:TextBox>
         

        </div>
 <div class="col-lg-3 col-md-6 col-sm-12">
  <span> Data Type </span>
      <div class="d-flex align-items-center gap-2">
     <asp:DropDownList ID="CboEmpcodetype"   runat="server" CssClass="form-control" >
      <asp:ListItem>Int</asp:ListItem>
      <asp:ListItem>Char</asp:ListItem>
      <asp:ListItem>Nvarchar</asp:ListItem>
    </asp:DropDownList> 
     <br />
      <asp:TextBox ID="txtdigit"  Text="8" Width="50px" runat="server" MaxLength="2"  CssClass="form-control"></asp:TextBox>
        </div>
      </div>

<div class="col-lg-3 col-md-6 col-sm-12">
 <span>Log Date Time</span> 
    <div class="d-flex align-items-center gap-2">
    <asp:TextBox ID="txtLogDateTime" runat="server" Text="LogDateTime" MaxLength="155"  CssClass="form-control"></asp:TextBox>
     <asp:CheckBox ID="chktxtLogDateTime" runat="server"  />
    </div>
 </div>
<div class="col-lg-3 col-md-6 col-sm-12">
<span>Format </span>
    <asp:TextBox ID="txtLogDateTimeformat" runat="server" Text="yyyy-MM-dd HH:mm:ss" MaxLength="155" CssClass="form-control"></asp:TextBox>
  
</div>

<div class="col-lg-3 col-md-6 col-sm-12">
     <div class="d-flex align-items-center gap-2">
         <span>Log Date  </span>
         <asp:CheckBox ID="chktxtLogDate" runat="server"  />
       </div>
         <asp:TextBox ID="txtLogDate" runat="server" Text="LogDate" MaxLength="155" CssClass="form-control"></asp:TextBox>

 </div>
<div class="col-lg-3 col-md-6 col-sm-12">
<span>Format </span><asp:TextBox ID="txtLogDateFormat" runat="server" Text="yyyy-MM-dd" MaxLength="155" CssClass="form-control"></asp:TextBox>
</div>
<div class="col-lg-3 col-md-6 col-sm-12">
    <span>Log Time </span>
      <div class="d-flex align-items-center gap-2">
       <asp:TextBox ID="txtLogTime" runat="server" Text="LogTime" CssClass="form-control"></asp:TextBox>
     <asp:CheckBox ID="chktxtLogTime" runat="server"  />
      </div>
 </div>
<div class="col-lg-3 col-md-6 col-sm-12">
<span>Format </span><asp:TextBox ID="txtLogTimeFormat" runat="server" Text="HH:mm:ss" MaxLength="155" class="form-control"></asp:TextBox>
  
</div>
<div class="col-lg-3 col-md-6 col-sm-12">
 <span>Download Date Time </span> 
    <div class="d-flex align-items-center gap-2">
    <asp:TextBox ID="txtDownloadDateTime" runat="server" Text="DownloadDateTime" class="form-control" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtDownloadDateTime" runat="server"  />
 </div> </div>

<div class="col-lg-3 col-md-6 col-sm-12">
    <span>Format </span>
       <div class="d-flex align-items-center gap-2">
           <asp:TextBox ID="DownloadDateTimeFormat" runat="server" Text="yyyy-MM-dd HH:mm:ss" MaxLength="155" class="form-control"></asp:TextBox>
       </div>
</div>
<div class="col-lg-3 col-md-6 col-sm-12">
 <span>In/Out Direction</span> 
           <div class="d-flex align-items-center gap-2">
    <asp:TextBox ID="txtDirection" runat="server" Text="Direction" MaxLength="155" class="form-control"></asp:TextBox>
<asp:CheckBox ID="chktxtDirection" runat="server"  />
 </div></div>
 <div class="col-lg-3 col-md-6 col-sm-12">
<span>In Out </span>
   <div class="d-flex align-items-center gap-2">
  <asp:TextBox ID="txtin" Width="70px" runat="server" Text="In" MaxLength="10" cssClass="form-control"></asp:TextBox>
  <asp:TextBox ID="txtout" Width="70px" runat="server" Text="Out" MaxLength="10" cssClass="form-control"></asp:TextBox>
</div>
 </div>
<div class="col-lg-3 col-md-6 col-sm-12">
 <span>Device Serial No </span> 
       <div class="d-flex align-items-center gap-2">
    <asp:TextBox ID="txtDeviceSerialNumber" runat="server" Text="DeviceSrno" MaxLength="155" class="form-control"></asp:TextBox>
<asp:CheckBox ID="chktxtDeviceSerialNumber" runat="server"  />
 </div>
     </div>
  
     <div class="col-lg-3 col-md-6 col-sm-12">
 <span>Device No </span>
          <div class="d-flex align-items-center gap-2">
         <asp:TextBox ID="txtdeviceid" runat="server" Text="DeviceNo" MaxLength="155" class="form-control"></asp:TextBox>
<asp:CheckBox ID="chktxtdeviceid" runat="server"  />
 </div>
 </div>
                   
       <div class="col-lg-3 col-md-6 col-sm-12">
 <span>Device Name </span>
                <div class="d-flex align-items-center gap-2">
           <asp:TextBox ID="txtDeviceipAddress" runat="server" Text="DeviceName" MaxLength="155" class="form-control"></asp:TextBox>
<asp:CheckBox ID="chktxtDeviceipAddress" runat="server"  />
 </div> </div>

 <div class="col-lg-3 col-md-6 col-sm-12">
 <span>Want to Upload Manual Punch </span>
<asp:CheckBox ID="Chk_upload_Manual_punch" runat="server"  />
 </div>

  <div class="col-lg-3 col-md-6 col-sm-12">
   <div class="d-flex align-items-center gap-2">
  <asp:Label ID="LblGps" Visible="false"  runat="server" Text=" Want to Upload Mobile Attendance" class="form-control"></asp:Label>   
  <asp:CheckBox ID="Chk_uploadMobile_Att"  Visible="false"  runat="server"  />
 </div>
  </div>
 </div> 

   <div class="hr-label">
  <h2 class="my-4 sub-heading">  Manual Data Export in Parallel Database </h2>
</div>
  <div class="row align-items-center">                   
       <div class="col-lg-3 col-md-6 col-sm-12">
<span>From Date  </span>  <asp:TextBox ID="txtfromdate" runat="server"  class="datepicker form-control"></asp:TextBox>
 
 </div>

       <div class="col-lg-3 col-md-6 col-sm-12">
<span>To Date </span> <asp:TextBox ID="txttodate" runat="server"  class="datepicker form-control"></asp:TextBox>
 
            
 </div>
       <div class="col-lg-6 col-md-6 col-sm-12">
      <div class="d-flex justify-content-end">
  <asp:Button ID="Btn_uploadAttendance" runat="server"   Text="Upload Data"  
                                        type="button" class="btn btn-primary mr-20" OnClick="Btn_uploadAttendance_Click"
                                       /></div>
            
 </div>
 </div> 

 


                        </div>
                    </div>
                </div>
            </div>
        </div>
        </div>
        <script src="js/jquery.minfd53.js" type="text/javascript"></script>
    <script type="text/javascript" src="css/jqueryui-datepickr/jquery-ui.js"></script>
    <script type="text/javascript">
        $(".datepicker").datepicker({
            dateFormat: "dd/mm/yy",
        });
    </script>
        <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />    
    </form>
    </div>   
</body>
</html>

