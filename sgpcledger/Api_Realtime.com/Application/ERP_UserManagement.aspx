<%@ page language="C#" autoeventwireup="true" inherits="ERP_UserManagement, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title> User Management</title>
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

.all-btns {
    border: 1px solid #eee;
    padding: 15px 15px !important;
    border-radius: 5px;
    box-shadow: rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.15) 0px 0px 0px 1px;
}
    </style>
</head>
<body>
    <div class="right-content">
    <form id="form1" runat="server">
        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />
        <!-- Page Content -->
            <style>
        .custom-card {
           
          }

        .card-box{
            background:#e0e0e0 !important;
            color:#000 !important;
            display:flex;
            align-items:center;
            justify-content:space-between;
            padding:8px 10px;
            color: #4c5258 !important;
        }

        .auto-style1{
            font-weight:600 !important;
        }

        .custom-table-box{
            overflow-y:hidden !important;
        }
        .custom-table-box tbody tr th:first-child{
                min-width: 80px !important;
        }

        .custom-table-box tbody tr th {
            background: #000 !important;
            color: #fff !important;
            font-size: 14px !important;
            font-weight: 500;
            min-width: 300px;
        }

        .all-btns{
            padding:0 20px;
            
        }

      .all-btns input {
            height: auto !important;
            margin-bottom: 10px;
            margin-right:5px;
        }

        </style>
             
               
        <script src="js/jquery.sumoselect.js" type="text/javascript"></script>
          
        <asp:ScriptManager ID="ScriptManager1" runat="server"></asp:ScriptManager>
        <div class="container-fluid main-content-box" id="usermanger12" runat="server">
            <div class="dash-pane2 mt-5" style=""margin-top:"20px">
                <div class="card rounded bg-white border-0 custom-card">
                    <div class="card-header card-header-warning" id="cardheadergreen" runat="server">
                        <div class="row align-items-center">
                            <div class="col-xl-5 col-lg-5 colmd-6 col-12  mb-0">
                                  <h4 class="card-title p-0"><i class="fa fa-list fa-fw"></i>
                                      <asp:Label ID="Label1" runat="server" Text="User Manager"></asp:Label>
                                   </h4>
                            </div>
                        <div class="col-xl-7 col-lg-7 col-md-6 col-12 mb-0">
                        <div class="d-flex justify-content-end gap-2 card-title p-0">
                            <asp:Button ID="Button8" runat="server" type="button" Text="Get User List" 
                                class="btn btn-danger" OnClick="Button8_Click1" />
                             

                        <asp:Label ID="UpdateTimeTxt" runat="server" Visible="false"></asp:Label>
                                
                        <asp:Label ID="mTransIdTxt" runat="server" Visible="False"></asp:Label>
                        </div>
                    </div>
                    </div>
                    </div>
                    <div class="card-body main-container-form px-4 pt-4">
                            <div class="row align-items-start">
                                  <div class="col-lg-12 col-12">
                                  <div class="row align-items-end">
                                <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                    <asp:Label ID="Label9" runat="server" Text="Devices List:">
                                    </asp:Label>
                                    <asp:DropDownList ID="Device_List" runat="server" class="form-control"
                                        OnSelectedIndexChanged="Device_List_SelectedIndexChanged" AutoPostBack="false">
                                    </asp:DropDownList>
                                </div>
                            <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                      <asp:DropDownList ID="DropDownList1" runat="server" Height="32px"
                                        AutoPostBack="false" class="form-control" style="display:inline">
                                    </asp:DropDownList>
                                </div>
                           <div class="col-xl-4 col-lg-6 col-md-6 col-12">
                                        <asp:CheckBox runat="server" ID="checkbox"  Text="For Unique Record download and upload" CssClass="d-flex align-items-center"
                                        ToolTip="when you download and upload user then will upload only user which not Exist in Machine" />
                                </div>
                               </div>
                               </div>

                         <div class="col-lg-12 col-12">
                        <div class="gap-3 justify-content-between all-btns">
                                <asp:Button ID="Btn_Settime" runat="server" Text="Set Time" type="button"
                                class="btn  btn-danger"   Height="32px" OnClick="Btn_Settime_Click"  />
                            <asp:Button ID="BtnOpenDoor" runat="server" Text="Open Door" type="button"
                                class="btn  btn-danger"   Height="32px" OnClick="BtnOpenDoor_Click" />
                            <asp:Button ID="Button3" runat="server" Text="Clear Log" type="button"
                                class="btn  btn-danger " OnClick="Button3_Click" Height="32px" />
                            <asp:Button ID="Button6" runat="server" Text="Delete All User" type="button"
                                class="btn  btn-danger " OnClick="Button6_Click" Height="32px" />
                            <asp:Button ID="Btnuploadname" runat="server" Text="Upload Name" type="button"
                                class="btn  btn-danger " Height="32px" OnClick="Btnuploadname_Click" Visible="False" />
                            <asp:Button ID="Button12" runat="server" Text="Set Admin" type="button"
                                class="btn btn-danger " OnClick="Button12_Click" Height="32px" />
                            <asp:Button ID="Button4" runat="server" Text="Remove Admin" type="button"
                                class="btn btn-danger " OnClick="Button4_Click" Height="32px" />
                            <asp:Button ID="BtnDeleteUser" runat="server" Text="Delete User" type="button"
                                class="btn btn-danger " OnClick="BtnDeleteUser_Click" Height="32px" />
                            <asp:Button ID="Btnadd" runat="server" Text="Download All Users" OnClick="Btnadd_Click"
                                Height="32px" type="button" class="btn btn-danger "   />
                            <asp:Button ID="Button9" runat="server" Text="Upload Selected Users" type="button"
                                class="btn btn-danger " OnClick="Button9_Click1" Height="32px" />
                            <asp:Button ID="Button2" runat="server" Text="Load DB" type="button"
                                class="btn btn-danger " OnClick="Button2_Click" Height="32px" />
                            <asp:Button ID="Button7" runat="server" Text="Delete From DB" type="button"
                                class="btn btn-danger " OnClick="Button7_Click" Height="32px" />
                            <asp:Button ID="Btndisableuser" runat="server" Text="Disable User" type="button"
                                class="btn btn-danger " Height="32px" OnClick="Btndisableuser_Click" />
                            <asp:Button ID="btnenableuser" runat="server" Text="Enable User" type="button"
                                class="btn btn-danger " Height="32px" OnClick="btnenableuser_Click" />
                           
                            <asp:Button ID="BtnClearAllAdmin" runat="server" Text="Clear All Admin" type="button"
                                class="btn btn-danger " Height="32px" OnClick="BtnClearAllAdmin_Click"   />
                            <asp:Button ID="Button1" runat="server" Text="Back" class=" btn btn-danger"
                                OnClick="Button1_Click" Height="32px" />
                                <br />
                                <asp:Label ID="Label17" runat="server" Text="Label" Visible="False"></asp:Label>
                        </div>
                       </div>
                     
                         </div>

                        <div class="row" style="margin-left: 0px; margin-right: 0px; margin-top: 0px; display: none">
                            <div class="panel panel-primary" style="width: 100%">
                                <div class="panel-heading">
                                    <asp:Label ID="lblDeviceInfo" runat="server" Text="Device Info"></asp:Label>
                                </div>
                                <div class="panel-body" style="padding-bottom: 0px !important;">
                                    <div class="row" style="padding-top: 0px;">
                                        <div class="col-lg-4">
                                            <asp:Label ID="Label10" runat="server" Text="ID:  "></asp:Label>
                                            <asp:Label ID="LDev_ID" runat="server"></asp:Label>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div class="col-lg-12">

                            <br />
                        </div>
                        <!-------End User Manager--------->

                        <div class="row">
                            <div class="col-lg-12" style="height: auto;">
                                   <asp:UpdatePanel ID="UpdatePanel1" runat="server" UpdateMode="Conditional" ViewStateMode="Enabled">
                                 <ContentTemplate>
                                <div class="panel-heading mx-15 card-box">
                                        <div class="col-6 mb-0">
                                            <div class="row">
                                                <div class="col-2 mb-0 d-flex align-items-center">
                                                    <input type="checkbox" id="chkall" checked="checked"/>
                                                    <span>Select All</span>
                                                </div>
                                                <div class="col-6 mb-0">
                                                    <input type="text" id="searchtext" runat="server" class=" form-control search_textbox"  placeholder="Search here..."  />
                                                </div>
                                            </div>
                                        </div>
                                       <div class="col-6 mb-0">
                                           <div class="d-flex justify-content-end">
                                       <strong class="auto-style1"><span class="auto-style1">Result Message :</span></strong>
                                        <asp:Label ID="Label16" runat="server" Font-Bold="True"></asp:Label> &nbsp; &nbsp;<asp:Label ID="StatusTxt" runat="server"  ></asp:Label>
                                     </div>
                                   </div>
                                </div>
                                <div class="col-lg-12 mt-5">
                         
                               <div style="height: 350px; overflow-x: hidden; overflow-y: auto; margin-left: 0px; margin-right: 0px;"> 
                                           
        <div class="modal fade" id="userdetails" tabindex="-1" role="dialog" aria-hidden="true">
            <div class="modal-dialog modal-dialog-center" role="document">
                <div class="modal-content" style="border-radius: 10px; width: 600px; margin: auto;">
                    <div class="modal-header bg-grey-200" style="border-radius: 0px;border-bottom: 1px solid #e0e0e0;">
                        <div class="row" style="width:100%">
                            <div class="col-6">
                                <h5 class="modal-title" style="font-size: 20px; font-weight: 500;">Update user details</h5>
                            </div>
                            <div class="col-6 d-flex align-content-center">
                                <span class="text-danger h5" id="dds" runat="server"></span>
                            </div>
                        </div>
                    </div>
                    <hr />
                    <div class="modal-body">
                        <div class="row">
                            <div class="col-md-3 col-12 px-0">
                                <asp:Image ID="UserPhoto" ImageUrl="~/images/profile-icon.png" runat="server"
                                    EnableTheming="False" EnableViewState="False" style="width:100%;height:100%" />
                            </div>
                            <div class="col-md-8 col-12">
                                <table class="table mb-0" border="0">
                                    <tbody>
                                        <tr>
                                            <td class="border-0"><b>User Type</b></td>
                                            <td class="border-0">
                                                <asp:DropDownList ID="UserPriv" CssClass="form-control py-1 d-inline"
                                                    runat="server" Style="height: 2rem">
                                                    <asp:ListItem>User</asp:ListItem>
                                                    <asp:ListItem>Manager</asp:ListItem>
                                                    <asp:ListItem>OPERATOR</asp:ListItem>
                                                    <asp:ListItem Value="REGISTER">REGISTER</asp:ListItem>
                                                </asp:DropDownList>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>ID</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="UserID" runat="server" CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Name</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="UserName" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Pin</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="Password" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Card No</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="CardNum" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                         <tr>
                                            <td class="border-0"><b>QR Code</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="QRCode" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                    <hr />
                    <div class="modal-footer bg-grey-200 border-top py-2" style="border-radius: 0px;border-top: 1px solid #e0e0e0;">
                        <asp:Button ID="Button11" CssClass="btn btn-success mr-20" runat="server" Text="Upload in Device" OnClick="Button11_Click1" /><asp:Button ID="Button13" CssClass="d-none btn btn-secondary" runat="server" Text="Button" />
                        <asp:Button CssClass="btn btn-primary" data-dismiss="modal" runat="server" ID="save"
                            Text="Close" data-bs-dismiss="modal"  />
                           

                    </div>
                </div>
            </div>
        </div>


                 <div class="modal fade" id="userdetails1" tabindex="-1" role="dialog" aria-hidden="true">
            <div class="modal-dialog modal-dialog-center" role="document">
                <div class="modal-content" style="border-radius: 10px; width: 600px; margin: auto;">
                    <div class="modal-header bg-grey-200" style="border-radius: 0px;border-bottom: 1px solid #e0e0e0;">
                        <div class="row" style="width:100%">
                            <div class="col-6">
                                <h5 class="modal-title" style="font-size: 20px; font-weight: 500;">Update user details.</h5>
                            </div>
                            <div class="col-6 d-flex align-content-center">
                                <span class="text-danger h5" id="Span4" runat="server"></span>
                            </div>
                        </div>
                    </div>
                    <hr />
                    <div class="modal-body">
                        <div class="row">
                            <div class="col-md-3 col-12 px-0">
                                <asp:Image ID="Image1" ImageUrl="~/images/profile-icon.png" runat="server"
                                    EnableTheming="False" EnableViewState="False" style="width:100%;height:100%" />
                            </div>
                            <div class="col-md-8 col-12">
                                <table class="table mb-0" border="0">
                                    <tbody>
                                        <tr>
                                            <td class="border-0"><b>User Type</b></td>
                                            <td class="border-0">
                                                <asp:DropDownList ID="DropDownList2" CssClass="form-control py-1 d-inline"
                                                    runat="server" Style="height: 2rem">
                                                    <asp:ListItem>User</asp:ListItem>
                                                    <asp:ListItem>Manager</asp:ListItem>
                                                    <asp:ListItem>OPERATOR</asp:ListItem>
                                                    <asp:ListItem Value="REGISTER">REGISTER</asp:ListItem>
                                                </asp:DropDownList>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>ID</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="TextBox4" runat="server" CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Name</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="TextBox5" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Pin</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="TextBox6" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Card No</b></td>
                                            <td class="border-0">
                                                <asp:TextBox ID="TextBox7" runat="server"
                                                    CssClass="form-control d-inline"
                                                    style="height:2rem"></asp:TextBox>
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                    <hr />
                    <div class="modal-footer bg-grey-200 border-top py-2" style="border-radius: 0px;border-top: 1px solid #e0e0e0;">
                        <asp:Button ID="Button14" CssClass="btn btn-success mr-20" runat="server" Text="Send Command"   /><asp:Button ID="Button15" CssClass="d-none btn btn-secondary" runat="server" Text="Button" />
                        <asp:Button CssClass="btn btn-primary" data-dismiss="modal" runat="server" ID="Button16"
                            Text="Close" OnClientClick="userdetails111close()" />
                    </div>
                </div>
            </div>
        </div>

                                        
                                        <asp:GridView ID="Grid1" runat="server"
                                            class="table table-bordered table-hover table-striped custom-table-box"
                                            Style="font-size: 9pt" AutoGenerateColumns="False" DataKeyNames="Id"
                                            AutoOverflow="True" ondatabound="Grid1_DataBound"   OnRowCommand="Grid1_RowCommand"   >
                                            <Columns>
                                                <asp:TemplateField>
                                                    <ItemTemplate>
                                                        <asp:CheckBox ID="cbRows" runat="server" Checked="true" />
                                                    </ItemTemplate>
                                                </asp:TemplateField>
                                                <asp:BoundField DataField="user_id"  HeaderText="BiometricID" SortExpression="Address">
                                                </asp:BoundField>

                                                     <asp:BoundField DataField="user_type"  HeaderText="UserType" SortExpression="Address">
                                                </asp:BoundField>


                                                <asp:TemplateField>
                                                    <ItemTemplate>
                                                        <asp:Button ID="btnshowfromDB" runat="server"
                                                            Text="view details" type="button" class="btn" UseSubmitBehavior="False" CommandName="viewdetails" CommandArgument='<%# DataBinder.Eval(Container.DataItem,"Id") %>' />
                                                    </ItemTemplate>
                                                </asp:TemplateField>

                                       
                                                

                                            </Columns>
                                        </asp:GridView>
                                        
                                    </div>
                                </div>
                                    </ContentTemplate>
                                  </asp:UpdatePanel>
                                <div class="col-lg-12 mt-3 mb-3">
                                    <h3 class="sub-heading mb-2">Upload Users in Multiple Devices</h3>
                                    <asp:listbox runat="server" id="lstBoxTest" Width="350px" selectionmode="Multiple" CssClass="form-control">
                                    </asp:listbox>
                                      
                                    <div>
                           <div class="modal-body">
                        <div class="row align-items-start">
                                <div class="col-12"  >
                                <h5 class="modal-title" style="font-size: 18px; font-weight: 500; margin:10px 0;">Remote Enroll Command</h5>
                            </div>
                            <div class="row main-container-form align-items-start">
                                <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                    <span>User Type</span>
                                         <asp:DropDownList ID="DropDownList4" CssClass="form-control py-1 d-inline"
                                            runat="server" Style="height: 2rem">
                                            <asp:ListItem>User</asp:ListItem>
                                            <asp:ListItem>Manager</asp:ListItem>
                                            <asp:ListItem>OPERATOR</asp:ListItem>
                                            <asp:ListItem Value="REGISTER">REGISTER</asp:ListItem>
                                         </asp:DropDownList>
                                </div>
                                  <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                      <span>Enroll Numbe</span>
                                       <asp:TextBox ID="txtremoteENrollnumber" runat="server" CssClass="form-control d-inline"></asp:TextBox>
                                  </div>
                                    <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                        <span>Name</span>
                                         <asp:TextBox ID="txtremoteName" runat="server"  CssClass="form-control d-inline" style="height:2rem"></asp:TextBox>
                                    </div>
                                      <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                          <div class="d-flex gap-2 justify-content-between align-items-center">
                                         <span>Backup Numbe</span>
                                           <asp:CheckBox ID="CheckBox1" runat="server" Text="Enroll Face"  Visible="true"/>
                                              </div>
                                         <asp:DropDownList ID="DropDownList5" runat="server" CssClass="form-control mb-2">
                                         <asp:ListItem Value="0">Finger-0</asp:ListItem>
                                         <asp:ListItem Value="1">Finger-1</asp:ListItem>
                                         <asp:ListItem Value="2">Finger-2</asp:ListItem>
                                         <asp:ListItem Value="3">Finger-3</asp:ListItem>
                                         <asp:ListItem Value="4">Finger-4</asp:ListItem>
                                         <asp:ListItem Value="5">Finger-5</asp:ListItem>
                                         <asp:ListItem Value="6">Finger-6</asp:ListItem>
                                         <asp:ListItem Value="7">Finger-7</asp:ListItem>
                                         <asp:ListItem Value="8">Finger-8</asp:ListItem>
                                        <asp:ListItem Value="9">Finger-9</asp:ListItem>
                                        <asp:ListItem Value="11">Card</asp:ListItem>
                                          <asp:ListItem Value="12">Face</asp:ListItem>
                                          <asp:ListItem Value="21">QRCode</asp:ListItem>
                                    </asp:DropDownList>
                                       
                                    </div>
                                </div>
                                <div class="row main-container-form align-items-end ">
                               
                                   <div class="uploadFileBox col-xl-3 col-lg-3 col-md-6 col-12">
                                            <label style="font-size: 13px;">Select Photo (Note : Photo size Less then 32 Kb ,Less Then 1280X800) </label>
                                            <div class="uploadFileInput">
                                                <asp:FileUpload ID="FileUpload1" CssClass="form-control" runat="server" />
                                    </div>
                                   </div>
                                 <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                        <asp:Button ID="btnuploadPhoto" runat="server" class="btn btn-outline-danger mt-2"  Text="Upload Photo" type="button" OnClick="btnuploadPhoto_Click" />
                                         <asp:Button ID="BtnUploadZip" runat="server" class="btn btn-danger mt-2"  Text="Upload Photos (ZIP) " OnClick="BtnUploadZip_Click"  />
                                   </div>
                                    <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                                         <asp:Button ID="Button10"  runat="server" Text=" Send Remote Enroll Command to Device" type="button"  
                                class="btn btn-outline-danger"   OnClick="Button17_Click"   />
                                </div>
                                </div>
                          
                                <table class="table mb-0 d-none" border="0">
                                    <tbody>
                                        <tr>
                                            <td class="border-0"><b>User Type</b></td>
                                            <td class="border-0">
                                                <asp:DropDownList ID="DropDownList3" CssClass="form-control py-1 d-inline"
                                                    runat="server" Style="height: 2rem">
                                                    <asp:ListItem>User</asp:ListItem>
                                                    <asp:ListItem>Manager</asp:ListItem>
                                                    <asp:ListItem>OPERATOR</asp:ListItem>
                                                    <asp:ListItem Value="REGISTER">REGISTER</asp:ListItem>
                                                </asp:DropDownList>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Enroll Number</b></td>
                                            <td class="border-0">
                                              
                                            </td>
                                        </tr>
                                        <tr>
                                            <td class="border-0"><b>Name</b></td>
                                            <td class="border-0">
                                              
                                            </td>
                                        </tr>
                                        
                                        <tr>
                                            <td class="border-0"><b>Backup Number</b></td>
                                            <td class="border-0">
                                                <asp:DropDownList ID="cbo_remote_backupnumber" runat="server">
                 <asp:ListItem Value="0">Finger-0</asp:ListItem>
                 <asp:ListItem Value="1">Finger-1</asp:ListItem>
                 <asp:ListItem Value="2">Finger-2</asp:ListItem>
                 <asp:ListItem Value="3">Finger-3</asp:ListItem>
                 <asp:ListItem Value="4">Finger-4</asp:ListItem>
                 <asp:ListItem Value="5">Finger-5</asp:ListItem>
                 <asp:ListItem Value="6">Finger-6</asp:ListItem>
                 <asp:ListItem Value="7">Finger-7</asp:ListItem>
                 <asp:ListItem Value="8">Finger-8</asp:ListItem>
                <asp:ListItem Value="9">Finger-9</asp:ListItem>
         
                <asp:ListItem Value="11">Card</asp:ListItem>
                  <asp:ListItem Value="12">Face</asp:ListItem>
                  <asp:ListItem Value="21">QRCode</asp:ListItem>
             
           
            </asp:DropDownList>
                                            </td>
                                        </tr>


                                        <tr>

                                              <td class="border-0"><b></b> 
                                                  
                                              </td>
                                              <td class="border-0"><b><asp:CheckBox ID="Face1" runat="server" Text="Enroll Face"  Visible="true"/></b>
                                                  <%--<asp:RadioButton ID="Fp1" Text="FP" runat="server"  GroupName="sss"/>--%>   
                                              </td>


                                        </tr>

                                        <tr>
                                           
                                              <td colspan="2">
                                                  <asp:Button ID="Button17"  runat="server" Text=" Send Remote Enroll Command to Device" type="button"  
                                class="btn btn-success"   Height="32px" OnClick="Button17_Click"   />

                                              </td>

                                        </tr>
                                    </tbody>
                                </table>

                             

                            </div>
                        </div>
                    </div>
                                    </div>
                                    <div style="overflow-x: hidden; overflow-y: auto;">
                                        <asp:GridView ID="Gridstatus" runat="server" AutoGenerateColumns="False"
                                            class="table table-bordered table-hover table-striped"
                                            DataKeyNames="device_id" Style=" font-size: 9pt"
                                            Visible="False">
                                            <Columns>
                                                <asp:TemplateField HeaderText="Select">
                                                    <ItemTemplate>
                                                        <asp:CheckBox ID="CheckBox2" runat="server"
                                                            Style="text-align: center" />
                                                    </ItemTemplate>
                                                </asp:TemplateField>
                                                <asp:TemplateField HeaderText="Device ID">
                                                    <ItemTemplate>
                                                        <asp:Label ID="deviceid" runat="server"
                                                            Style="text-align: center" Text='<%# Eval("device_id") %>'>
                                                        </asp:Label>
                                                    </ItemTemplate>
                                                </asp:TemplateField>
                                                <asp:TemplateField HeaderText="Status">
                                                    <ItemTemplate>
                                                        <asp:Label ID="status" runat="server"
                                                            Text='<%# Eval("connected") %>'></asp:Label>
                                                    </ItemTemplate>
                                                </asp:TemplateField>
                                                 

                                            </Columns>
                                        </asp:GridView>
                                    </div>
                                    <div>
                                        <asp:Button ID="Button5" runat="server" Text="Refresh" type="button"
                                            class="btn btn-success mt-50 " OnClick="btnref_Click" Visible="false" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <asp:Panel ID="Panel2" runat="server" Visible="false">
                            <div class="row" style="margin-left: -15px; margin-right: -15px;">
                                <div class="col-lg-8">
                                    <div class="panel panel-primary">
                                        <div class="panel-heading">
                                            <asp:Label ID="Label2" runat="server" Text="Upload in Device"></asp:Label>
                                        </div>
                                        <div class="auto-style2" style="padding-top: 10px; padding-bottom: 8px">
                                            <div class="row">
                                                <div class="col-lg-2">
                                                    <b><span id="MainContent_lblDepartmentName">
                                                            <asp:Label ID="Label3" runat="server" Text="Enrollment  Id">
                                                            </asp:Label>
                                                        </span></b>
                                                    <asp:TextBox ID="txtcardno" runat="server" class="form-control">
                                                    </asp:TextBox>
                                                </div>

                                                <div class="col-lg-3">
                                                    <b>
                                                        <asp:Label ID="Label8" runat="server" Text="Backup Number">
                                                        </asp:Label>
                                                    </b>
                                                    <asp:DropDownList ID="cbobackupno" runat="server" TabIndex="8" class="form-control"
                                                       >
                                                        <asp:ListItem Value="11">Proximity Card</asp:ListItem>
                                                        <asp:ListItem Value="0">Finger No-1</asp:ListItem>
                                                        <asp:ListItem Value="1">Finger No-2</asp:ListItem>
                                                        <asp:ListItem Value="2">Finger No-3</asp:ListItem>
                                                        <asp:ListItem Value="3">Finger No-4</asp:ListItem>
                                                        <asp:ListItem Value="4">Finger No-5</asp:ListItem>
                                                        <asp:ListItem Value="5">Finger No-6</asp:ListItem>
                                                        <asp:ListItem Value="6">Finger No-7</asp:ListItem>
                                                        <asp:ListItem Value="9">Finger No-8</asp:ListItem>
                                                        <asp:ListItem Value="9">Finger No-9</asp:ListItem>
                                                        <asp:ListItem Value="9">Finger No-10</asp:ListItem>
                                                        <asp:ListItem Value="10">PIN</asp:ListItem>
                                                    </asp:DropDownList>
                                                </div>


                                                <div class="col-lg-3">
                                                    <b><span id="Span1">
                                                            <asp:Label ID="Label4" runat="server"
                                                                Text="proximity card No"></asp:Label>
                                                        </span></b>
                                                    <asp:TextBox ID="txtsmartcardno" runat="server"
                                                        class="form-control"></asp:TextBox>
                                                </div>
                                                <div class="col-lg-2">
                                                    <b><span id="Span2">
                                                            <asp:Label ID="Label5" runat="server" Text="Employee">
                                                            </asp:Label>
                                                        </span></b>
                                                    <asp:TextBox ID="TxtemployeeNAme" runat="server"
                                                        class="form-control"></asp:TextBox>
                                                </div>
                                                <div class="col-lg-2" style="padding-top: 20px;">
                                                    <asp:Button ID="btnsetuser" runat="server" Text="Upload in Device"
                                                        type="button" class="btn btn-success "
                                                        OnClick="btnsetuser_Click" style="height: 18px" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div class="col-lg-4">
                                    <div class="panel panel-primary">
                                        <div class="panel-heading">
                                            <asp:Label ID="Label6" runat="server" Text="Set Time"></asp:Label>
                                        </div>
                                        <div class="panel-body" style="padding-top: 30px; padding-bottom: 8px">
                                            <div class="row">
                                                <div class="col-lg-3" style="padding-top: 8px;">
                                                    <span id="Span3">
                                                        <asp:Label ID="Label7" runat="server" Text="Time"></asp:Label>
                                                    </span>
                                                </div>
                                                <div class="col-lg-5">
                                                    <asp:TextBox ID="TextBox3" runat="server" class="form-control"
                                                        Font-Bold="True">00:00:00</asp:TextBox>
                                                </div>
                                                <div class="col-lg-2">
                                                    <asp:Button ID="btnsettime" runat="server" Text="Set Time"
                                                        type="button" class="btn btn-success "
                                                        OnClick="btnsettime_Click" />
                                                    <asp:TextBox ID="TextBox1" runat="server" class="form-control"
                                                        Visible="False"></asp:TextBox>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                </div>



                            </div>

                        </asp:Panel>
                        <div class="col-lg-12">
                            <div class="row">
                                <div class="col-lg-3">
                                    <asp:Timer ID="Timer" runat="server" Enabled="false" Interval="3000"
                                        OnTick="Timer_Watch">
                                    </asp:Timer>
                                </div>
                                <div class="col-lg-9">
                                    <div class="row" style="display: none">
                                        <asp:Label ID="Label13" runat="server" Text="ID"></asp:Label>
                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;

                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                                        <asp:Label ID="Label14" runat="server" Text="Name"></asp:Label>
                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;

                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                                        <br />
                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                                        <br />
                                        &nbsp;&nbsp;&nbsp; Privilige&nbsp;&nbsp;&nbsp;



                                        <asp:DropDownList ID="UserList" runat="server" Width="130px">
                                        </asp:DropDownList>
                                        <br />
                                        <br />
                                        &nbsp;&nbsp;&nbsp;<asp:Label ID="Label15" runat="server" Text="Card">
                                        </asp:Label>
                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;

                                        <br />
                                        <br />
                                        &nbsp;&nbsp; Password&nbsp;

                                        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                                        <asp:TextBox ID="TextBox2" runat="server" Visible="False"></asp:TextBox>
                                        &nbsp;&nbsp;&nbsp;
                                        <br />
                                        <br />
                                        &nbsp;&nbsp;&nbsp;&nbsp;
                                        <asp:CheckBox ID="EnableUser" runat="server" Text="Enable" Visible="False" />
                                        &nbsp;&nbsp;&nbsp;
                                        <asp:CheckBox ID="Fp" runat="server" Text="FingerPrint" Checked="True" />
                                        &nbsp;&nbsp;&nbsp;
                                        <asp:CheckBox ID="Face" runat="server" Text="Face" Enabled="False" />
                                        <br />
                                    </div>
                                </div>
                            </div>
                        </div>
                
                    </div>
                </div>
            </div>

             <asp:Label ID="Label12" runat="server" Visible="false"  Text="Status:" style="font-weight: 600; ">
                                    </asp:Label>

             <asp:Label ID="Label11" runat="server" Text="Serial No:" visible="false"
                                        class="d-none">
                                    </asp:Label>
                                    <asp:Label ID="LDev_Name" runat="server" visible="false" class="d-none"></asp:Label>

              <asp:Image ID="StatusImg" runat="server"  Visible="false"  Height="20px" ImageUrl="~/images/redon.png"
                                        Width="20px" />
        </div>
        <script src="css/jqueryui-datepickr/jquery.js"></script>                       
        <script type="text/javascript" src="quicksearch.js"></script>
        <script type="text/javascript">
            function asd(){
            $('.search_textbox').quicksearch('table#MainContent_Grid1 tbody tr');
            }
            $('.search_textbox').quicksearch('table#MainContent_Grid1 tbody tr');
            document.addEventListener("DOMContentLoaded", function (event) {
                var chkol = document.getElementById("chkall");
                var trtbl = document.getElementById("MainContent_Grid1");
                var trchks = trtbl.querySelectorAll('input[type="checkbox"]');
                chkol.addEventListener('change', function (event) {
                    if (this.checked) {
                        for (i = 0; i < trchks.length; i++) {
                            trchks[i].checked = true;
                        }
                    } else {
                        for (i = 0; i < trchks.length; i++) {
                            trchks[i].checked = false;
                        }
                    }
                });
            });
        </script>
        <script type="text/javascript">
            $(document).ready(function () {
                $('#lstBoxTest').SumoSelect({ search: true, searchText: 'Enter here.' ,placeholder: 'Select Devices', selectAll: true });
            });
            function userdetails111() {
                //$('#userdetails').modal({
                //    backdrop: false,
                //    keyboard: false
                //});

                  $(document).ready(function () {{
            new bootstrap.Modal(document.getElementById('userdetails111')).show();
                  }
                  });  

            }
            function userdetails111close() {
                //$('#userdetails').modal({
                //show: 'false'
                //});
              
                 $(document).ready(function () {{
            new bootstrap.Modal(document.getElementById('userdetails111')).show('hide');
                  }
                 });

            }


            function userdetail1() {
                //$('#userdetails1').modal({
                //    backdrop: false,
                //    keyboard: false
                //});
                //'hide'
                
                  $(document).ready(function () {{
            new bootstrap.Modal(document.getElementById('userdetails')).show();
                  }
                  });

            }
            function usermod1close() {
                //$('#userdetails1').modal({
                //show: 'false'
                //});

                  $(document).ready(function () {{
            new bootstrap.Modal(document.getElementById('userdetails1')).show('hide');
                  }
                  });

            }


        </script>

        
        <link href="css/sumoselect.css" rel="stylesheet" type="text/css" />

    <script src="js/jquery.sumoselect.js" type="text/javascript"></script>
       <script type="text/javascript">
           $(document).ready(function () {
               
                $('#lstBoxTest').SumoSelect({ search: true, searchText: 'Enter here.' ,placeholder: 'Select Devices', selectAll: true });
              
           });
           </script> 

        <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />    
    </form>
    </div>   
</body>
</html>

