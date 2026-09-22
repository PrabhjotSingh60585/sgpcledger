<%@ page language="C#" autoeventwireup="true" inherits="ERP_Third_PartyApi, App_Web_hkoqzaxf" %>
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
        <asp:ScriptManager ID="ScriptManager1" runat="server"></asp:ScriptManager>
        <!-- Page Content -->
     <div class="main-panel" style="height:100vh">
        <div class="content">
            <div class="container" id="uploadfromusb" runat="server">
                <div class="row dash-pane2">
                    <div class="card">
                        <br />
                        <div class="card-header card-header-warning">
                          <h4 class="card-title"><i class="fa fa-edit fa-fw"></i><asp:Label ID="lblUploadFromUSB" runat="server" Text="Parallel Data Export Setting ( Third-party API integration With Cloud Attendnace Platform)"></asp:Label>&nbsp;
                              <asp:HyperLink ID="HyperLink2" runat="server" 
                    NavigateUrl="~/Downloads/api_integration.pdf"> <i class="fa fa-download"></i>Download Document</asp:HyperLink>
                            </h4>
                        </div>
                        <div class="card-body">
                            <asp:UpdatePanel ID="updMethod" runat="server" UpdateMode="Conditional">
    <ContentTemplate>
                         <div class="row mb-3">

                              <div class="col-md-2">
      API Type <br />
      <asp:DropDownList ID="txtJsonArrayName"
        runat="server"  Height="25px"  Width="150px"
          AutoPostBack="true"
        OnSelectedIndexChanged="CBOSelectMethod_SelectedIndexChanged">
        <asp:ListItem>Third Party Api</asp:ListItem>
        <asp:ListItem>greytHR</asp:ListItem>
    </asp:DropDownList>
  </div>
  <!-- Database Type -->
  <div class="col-md-2">
      Request Method <br />
      <asp:DropDownList ID="CBODatabasetype"  Height="25px"  Width="150px"  runat="server"  >
      <asp:ListItem>GET</asp:ListItem>
      <asp:ListItem>POST</asp:ListItem>
     
    </asp:DropDownList>
  </div>

  <!-- Port Number -->
  <div class="col-md-2">
   Authorization Auth Type
      <br />
       <asp:DropDownList ID="txtportno"  Height="25px"  Width="150px"  runat="server" AutoPostBack="True" OnSelectedIndexChanged="txtportno_SelectedIndexChanged"  >
      <asp:ListItem>No Auth</asp:ListItem>
      <asp:ListItem>Basic Auth</asp:ListItem>
      <asp:ListItem>Bearer token</asp:ListItem>
     <asp:ListItem>API Key</asp:ListItem>
    </asp:DropDownList>

     
 
  </div>

 
  <div class="col-md-2">
      <asp:Label ID="Lbl_txtserverName" runat="server" Text=""></asp:Label>
    <br />   <asp:TextBox ID="txtserverName" runat="server" MaxLength="155" Visible="False"></asp:TextBox>
  </div>
       <div class="col-md-2">
      <asp:Label ID="Lbl_txtdatabasename" runat="server" Text=""></asp:Label>
     <br /><asp:TextBox ID="txtdatabasename" runat="server" MaxLength="155" Visible="False"></asp:TextBox>
  </div>


       <div class="col-md-2">
      <asp:Label ID="LblKey1" runat="server" Text=""></asp:Label>
    <br />   <asp:TextBox ID="Txtkey1" runat="server" MaxLength="155" Visible="False"></asp:TextBox>
  </div>
       <div class="col-md-2">
      <asp:Label ID="Lblvalue1" runat="server" Text=""></asp:Label>
     <br /><asp:TextBox ID="TxtValue1" runat="server" MaxLength="155" Visible="False"></asp:TextBox>
  </div>
 
        

      <div class="col-md-2">
   <asp:Label ID="Lbl_txtusername" runat="server" Text=""></asp:Label>
    <br />
            <asp:DropDownList ID="txtusername"  Height="25px"  Width="150px"  runat="server"    Visible="false"    >
      <asp:ListItem>Header</asp:ListItem>
      <asp:ListItem>Query Params</asp:ListItem>
       
    </asp:DropDownList>

      
  </div>
</div>  
                            
 <div class="row">

 

  

  <div class="col-md-2 mb-3">
   <asp:Label ID="Lbl_txtpwd" runat="server" Text="Content-Type"></asp:Label>
    <br /> 
  
   <asp:DropDownList ID="txtpwd"  Height="25px"  Width="150px"  runat="server" AutoPostBack="True" OnSelectedIndexChanged="txtportno_SelectedIndexChanged"  >
      <asp:ListItem>application/json</asp:ListItem>
      
    </asp:DropDownList>
  </div>
     <div class="col-md-2 mb-3 d-none ">
   <asp:Label ID="Label2" runat="server" Text="Json Type"></asp:Label>
    <br /> 
  
   <asp:DropDownList ID="cboJsonType"  Height="25px"  Width="150px"  runat="server" AutoPostBack="True" OnSelectedIndexChanged="cboJsonType_SelectedIndexChanged"  >
      <asp:ListItem>Simple json Format</asp:ListItem>
       <asp:ListItem>json Array</asp:ListItem>
    </asp:DropDownList>
  </div>
      <div class="col-md-2 mb-3 d-none " id="lblJsonArrayName" runat="server"  visible="false"    >
   <asp:Label ID="Label4" runat="server" Text="Json Array Name"></asp:Label>
    <br /> 
  
<%-- <asp:TextBox ID="txtJsonArrayName" runat="server" MaxLength="155"  ></asp:TextBox>--%>
  </div>
      <div class="col-md-2 mb-3" id="lblrrayLength" runat="server"  visible="false" >
   <asp:Label ID="Label3" runat="server" Text="Json Array Length"></asp:Label>
    <br /> 
  
 <asp:TextBox ID="txtJsonArrayLength" runat="server" MaxLength="155"  ></asp:TextBox>
  </div>

     
  <div class="col-md-2 mb-3">
   <asp:Label ID="Label1" runat="server" Text="Data Sending Format"></asp:Label>
    <br /> 
  
   <asp:DropDownList ID="CboDataSendingFormat"  Height="25px"  Width="150px"  runat="server" AutoPostBack="True" OnSelectedIndexChanged="txtportno_SelectedIndexChanged"  >
      <asp:ListItem>Body</asp:ListItem>
      <asp:ListItem>Query String (Query Params)</asp:ListItem>
    
    </asp:DropDownList>
  </div>

</div>

                         
          <asp:Panel ID="pnlMethod" runat="server">                   

<div class="hr-label">
  <span>
      Third-party API  Mapping Parameters Fields. </span>
</div>
 <div class="row">
      <div class="col-md-6">
        <asp:CheckBox ID="Chk_ActiveParallelDB"   runat="server" Font-Bold="True" /> Active Parallel Third-party API Transfer  
          <br />
          
   API URL<asp:TextBox ID="TxtTableName" Width="100%" runat="server" MaxLength="3000"></asp:TextBox>
  </div>
      <div class="col-md-6">
  <br />          <br />
 <asp:Button ID="BtnViewError" runat="server" Text="View Error Logs"  
                                        type="button" class="btn btn-warning mr-20"
                                        Width="120px" OnClick="BtnViewError_Click"  />
  </div>
     </div> 
    <br />
                            

     
   <div class="row">
  <div class="col-md-3 d-none ">
     <b> <asp:CheckBox ID="Chk_IsuploadEmpcode"   runat="server" />For Emp.Code & Name From Realtime Cloud</b><br /> <asp:TextBox ID="txtempcode" runat="server" Text="BiometricID" MaxLength="155"></asp:TextBox>
           
      <asp:CheckBox ID="chktxtempcode" Height="25px"  runat="server" Font-Size="Larger"  />

        </div>
  <div class="col-md-2">
   
   Data Type<br /><asp:DropDownList ID="CboEmpcodetype"  Height="25px"    runat="server"  >
      <asp:ListItem>Int</asp:ListItem>
      <asp:ListItem>Char</asp:ListItem>
      <asp:ListItem>Nvarchar</asp:ListItem>
    </asp:DropDownList>
            Digit=   
      <asp:TextBox ID="txtdigit"  Text="8" Width="50px" runat="server" MaxLength="2"></asp:TextBox>
        </div>

</div>
                             <div class="row">
<div class="col-md-3">
 Employee Name<br /> <asp:TextBox ID="txtDirection" runat="server" Text="Direction" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtDirection" runat="server"  />
 </div>
 <div class="col-md-4 d-none ">
In&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Out<br /><asp:TextBox ID="txtin" Width="70px" runat="server" Text="In" MaxLength="10"></asp:TextBox>
  <asp:TextBox ID="txtout" Width="70px" runat="server" Text="Out" MaxLength="10"></asp:TextBox>
  
</div>
      
</div>

<div class="row">
<div class="col-md-3">
 Log Date Time<br /> <asp:TextBox ID="txtLogDateTime" runat="server" Text="LogDateTime" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtLogDateTime" runat="server"  />
 </div>
 <div class="col-md-4">
Format<br /><asp:TextBox ID="txtLogDateTimeformat" runat="server" Text="yyyy-MM-dd HH:mm:ss" MaxLength="155"></asp:TextBox>
  
</div>
</div>

 <div class="row">
<div class="col-md-3">
 Log Date<br /> <asp:TextBox ID="txtLogDate" runat="server" Text="LogDate" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtLogDate" runat="server"  />
 </div>
 <div class="col-md-4">
Format<br /><asp:TextBox ID="txtLogDateFormat" runat="server" Text="yyyy-MM-dd" MaxLength="155"></asp:TextBox>
  
</div>
</div>

<div class="row">
<div class="col-md-3">
 Log Time<br /> <asp:TextBox ID="txtLogTime" runat="server" Text="LogTime"></asp:TextBox>
<asp:CheckBox ID="chktxtLogTime" runat="server"  />
 </div>
 <div class="col-md-4">
Format<br /><asp:TextBox ID="txtLogTimeFormat" runat="server" Text="HH:mm:ss" MaxLength="155"></asp:TextBox>
  
</div>
</div>

 <div class="row">
<div class="col-md-3">
 Download Date Time<br /> <asp:TextBox ID="txtDownloadDateTime" runat="server" Text="DownloadDateTime" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtDownloadDateTime" runat="server"  />
 </div>
 <div class="col-md-4">
Format<br /><asp:TextBox ID="DownloadDateTimeFormat" runat="server" Text="yyyy-MM-dd HH:mm:ss" MaxLength="155"></asp:TextBox>
  
</div>
</div>



 <div class="row">
<div class="col-md-3">
 Device Serial No<br /> <asp:TextBox ID="txtDeviceSerialNumber" runat="server" Text="DeviceSrno" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtDeviceSerialNumber" runat="server"  />
 </div>
  
     <div class="col-md-3">
 Device No<br /> <asp:TextBox ID="txtdeviceid" runat="server" Text="DeviceNo" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtdeviceid" runat="server"  />
 </div>
     </div>
          <div class="row">                   
       <div class="col-md-3">
 Device Name<br /> <asp:TextBox ID="txtDeviceipAddress" runat="server" Text="DeviceName" MaxLength="155"></asp:TextBox>
<asp:CheckBox ID="chktxtDeviceipAddress" runat="server"  />
 </div>

 <div class="col-md-3">
 Want to Upload Manual Punch<br />  
<asp:CheckBox ID="Chk_upload_Manual_punch" runat="server"  />
 </div>

  <div class="col-md-3">
      <asp:Label ID="LblGps" Visible="false"  runat="server" Text=" Want to Upload Mobile Attendance"></asp:Label><br />  
<asp:CheckBox ID="Chk_uploadMobile_Att"  Visible="false"  runat="server"  />
 </div>
 </div> 
      </asp:Panel>
        </ContentTemplate>

     <Triggers>
        <asp:AsyncPostBackTrigger ControlID="txtJsonArrayName" EventName="SelectedIndexChanged" />
    </Triggers>
</asp:UpdatePanel>
   <div class="hr-label">
  <span>
    Manual Data Export in Parallel Database </span>
</div>
  
  <div class="row">                   
       <div class="col-md-3">
From Date  <br /> <asp:TextBox ID="txtfromdate" runat="server"  class="datepicker" AutoCompleteType="Disabled"></asp:TextBox>
 
 </div>

       <div class="col-md-3">
To Date <br /><asp:TextBox ID="txttodate" runat="server"  class="datepicker" AutoCompleteType="Disabled"></asp:TextBox>
 
            
 </div>
        

       <div class="col-md-3">
           <br />
  <asp:Button ID="Btn_uploadAttendance" runat="server"   Text="Upload Data"  
                                        type="button" class="btn btn-primary mr-20" OnClick="Btn_uploadAttendance_Click"
                                       />
            
 </div>
 </div> 

<br />

 <div class="bottomBtns mt-15">
                                    
                                     <asp:Button ID="Button1" runat="server" Text="Save"  
                                        type="button" class="btn btn-success mr-20"
                                        Width="120px" OnClick="Button1_Click2" />

                                    <asp:Button ID="cmdcancel" runat="server" type="button" Text="Close"
                                          class="btn btn-danger" Width="120px" OnClick="cmdcancel_Click2" />
                                </div>
                            
                     
                             

                            
                        </div>
                    </div>
                </div>
            </div>
        </div>
         </div> 
    
          <!-- js script -->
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

