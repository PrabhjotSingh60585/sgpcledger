<%@ page language="C#" autoeventwireup="true" inherits="ERP_AttendanceLog, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>
<%@ Register Assembly="AjaxControlToolkit" Namespace="AjaxControlToolkit" TagPrefix="AjaxControlToolkit" %>
<%@ Register Assembly="AjaxControlToolkit" Namespace="AjaxControlToolkit" TagPrefix="cc1" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Realtime - Download Attendance</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />   
    <link href="css_new/bootstrap-icons.min.css" rel="stylesheet" />
     <style>
  .breadcrumb {
    display: flex;
    flex-wrap: wrap;
    padding: .05rem 0rem;
    /* margin-bottom: 1rem; */
    list-style: none;
    background-color: #fff !important;
    border-radius: .25rem;
    color: #E15C11;
    font-size: 18px;
    font-weight: 500;
}
.card [class*=card-header-]:not(.card-header-icon):not(.card-header-text):not(.card-header-image) {
    border-radius: 3px;
    margin-top: -20px;
    padding: 7px;
    padding-left: 10px;
}
.table>tbody>tr>td, .table>tbody>tr>th, .table>tfoot>tr>td, .table>tfoot>tr>th, .table>thead>tr>td, .table>thead>tr>th {
    padding: 7px 8px;
    vertical-align: middle;
    border-color: #ddd;
}
#MainContent_Button3
{
    margin-left:8px;
}
.panel-heading {
    padding: 7px;
    background: #ff7038fa !important;
    font-size:16px;
}
.panel
{
    background:#eee;
}
#MainContent_Label1
{
       font-size:13px;
    font-weight:bold;   
}
#MainContent_lblFromDate
{
    font-size:13px;
    font-weight:bold; 
}
#MainContent_lblToDate
{
    font-size:13px;
    font-weight:bold; 
}
#MainContent_Label2
{
  font-size:13px;
  font-weight:bold;    
}
#MainContent_Label3
{
   font-size:13px;
  font-weight:bold;
}
#MainContent_Label11
{
   font-size:13px;
  font-weight:bold;   
}

 .optWrapper.selall.multiple {
                width:500px;
            }

   .SumoSelect .select-all {
                padding: 4px 0 3px 35px;
                height:35px !important;
            }

            .SumoSelect>.CaptionCont>label {
                position: absolute !important;
            }

            .SumoSelect>.CaptionCont>label>i {
                top: 8px;
            }
            .panel-heading {
                padding: 10px;
                background: #000 !important;
                font-size: 16px;
                color: #fff;
            }

                .SumoSelect{
                     width:100% !important;
                }

     .SumoSelect select {
    padding: 12px 10px;
    border-radius: 12px;
}
  </style>
</head>
<body>
    <form id="form1" runat="server">
        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />
        <!-- Page Content -->
        <asp:ScriptManager ID="ScriptManager1" runat="server" />
        <div class="main-panel">
            <div class="content">
                <div class="container-fluid" id="branchlist" runat="server">              
                    <div class="card rounded bg-white border-0 custom-card" id="errorlist" runat="server">
                    <div class="card-header card-header-primary d-flex justify-content-between align-items-center">
                        <h4 class="card-title mb-0 text-white">
                            <asp:Label ID="lblDownloadAttendanceFrom" runat="server" Text="<i class='bi bi-card-list'></i> Download Attendance"/> 
                        </h4>
                         <div class="d-flex align-items-center justify-content-end gap-2">
                                  <asp:Button ID="Button1" runat="server" type="button" Text="Connect "
                                   class="btn btn-dange" onclick="Button1_Click1" Visible="False"
                                   />

                                   <asp:Button ID="Button3" runat="server" type="button" Text="Download All Attendance"
                                   CssClass="btn btn-danger" onclick="Button3_Click" />

                                   <asp:Button ID="Button4" runat="server" type="button" Text="Download New Attendance" Visible="false"
                                   class="btn btn-danger" onclick="Button4_Click"   />

                                   <asp:Button ID="Button2" runat="server" type="button" Text="Close"
                                   class="btn btn-outline-danger" onclick="Button2_Click"  />
                            </div>
                    </div>
                       
                                 <div class="card-body">
                 <div class="row main-container-form mb-3">
                          
                <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                 <asp:Label ID="Label1" runat="server" Text="Devices:"></asp:Label>
                <asp:listbox runat="server" id="Device_List" selectionmode="Multiple"></asp:listbox>   
                </div>       
        
        <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                             <asp:Label ID="lblFromDate" runat="server" Text="From Date"></asp:Label>
                              <asp:TextBox ID="txtdate" runat="server" class="form-control"  />
            <cc1:CalendarExtender ID="cal1" runat="server" TargetControlID="txtdate" Format="dd/MM/yyyy"  />
                </div>

                 <div class="col-xl-3 col-lg-3 col-md-6 col-12">
                <asp:Label ID="lblToDate" runat="server" Text="To Date"></asp:Label>
                      <asp:TextBox ID="txttodate" runat="server" class="form-control" 
                         
                           />
                      <cc1:CalendarExtender ID="CalendarExtender1" runat="server" Format="dd/MM/yyyy" 
                          TargetControlID="txttodate" />
                              
                              </div>

                 </div>
                <div class="row">
                 <div class="panel panel-primary" style="width:100%">
                 <div class="panel-heading">
                 <asp:Label ID="lblDeviceInfo" runat="server" Text="Device Info"></asp:Label>
                 </div>
                 <div class="panel-body" style="padding-bottom:10px !important; visibility: hidden;">
                   <div class="row" style="padding-top:15px;">
                      <div class="col-lg-4">
                              <asp:Label ID="Label2" runat="server" Text="ID:  "></asp:Label>
        <asp:Label ID="LDev_ID" runat="server"></asp:Label>
                              </div>
                               <div class="col-lg-4">
                              <asp:Label ID="Label3" runat="server" Text="Serial No:  "></asp:Label>
        <asp:Label ID="LDev_Name" runat="server"></asp:Label>
                              </div>
                               <div class="col-lg-4">
                              <asp:Label ID="Label11" runat="server" Text="Connect Status:"></asp:Label>
        <asp:Image ID="StatusImg" runat="server" Height="20px" 
            ImageUrl="~/images/redon.png" Width="20px" />
                              </div>
                             
 
                 </div>
                 
                 </div>
                 </div>
                 </div>

               
               

            <div class="row">
             <div class="table-responsive custom-table" style="height:250px; overflow:auto">
                 <asp:GridView ID="Grid1" runat="server" AutoGenerateColumns="False"
                                AllowSorting="false" ClientIDMode="Static"
                                AllowPaging="true" PageSize="20" 
                                GridLines="Both" BorderStyle="Solid" BorderWidth="1px" BorderColor="Black"                                
                                 class="table-responsive custom-table">

                        <HeaderStyle />
                        <RowStyle  />
                        <AlternatingRowStyle  />
         
          <Columns>
             
             
                <asp:BoundField DataField="User_Id" HeaderText="User_Id" SortExpression="Father Name">
               
            </asp:BoundField>
              
            
            <asp:BoundField DataField="PunchDateTime" HeaderText="PunchDateTime" SortExpression="Desig_Name">

                 
                 
            </asp:BoundField>
                <asp:BoundField DataField="Device_Srno" HeaderText="Device_Srno" SortExpression="Desig_Name">

                 
                 
            </asp:BoundField>
               <asp:BoundField DataField="verify_mode" HeaderText="verify_mode" SortExpression="verify_mode">

                 
                 
            </asp:BoundField>
           
           
           </Columns>
         
      </asp:GridView> 
                 </div>
            </div>
           
                <asp:Label ID="UpdateTimeTxt" runat="server" Visible="false"></asp:Label>
                <asp:Label ID="StatusTxt" runat="server" Visible="false"></asp:Label>
                  <asp:Label ID="mTransIdTxt" runat="server" Visible="false"></asp:Label>
                
          
                </div>
              </div>
 <div class="col-lg-12" style="display:none;">
                        <div class="panel panel-primary">
      
                              <div class="panel-heading">
                                <h3 class="panel-title"><asp:Label ID="lblConnectDevice" runat="server" Text="Connect Device" Visible="false"></asp:Label>  </h3>
                            </div>
                       


                            </div>
                            </div> 
                          
                          
                        
                    </div>

                </div>
            </div>
       

        <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />    
    </form>
    <script src="js/jquery.minfd53.js" type="text/javascript"></script>
    
        <script type="text/javascript">
            $(document).ready(function () {
                $('#MainContent_Device_List').SumoSelect({ search: true, searchText: 'Enter here.' ,placeholder: 'Select Devices', selectAll: true });
            });
            function userdetail() {
                $('#userdetails').modal({
                    backdrop: false,
                    keyboard: false
                });
            }
            function usermodclose() {
                $('#userdetails').modal({
                show: 'false'
                });
            }


            function userdetail1() {
                $('#userdetails1').modal({
                    backdrop: false,
                    keyboard: false
                });
            }
            function usermod1close() {
                $('#userdetails1').modal({
                show: 'false'
                });
            }


        </script>

    <link href="css/sumoselect.css" rel="stylesheet" type="text/css" />

    <script src="js/jquery.sumoselect.js" type="text/javascript"></script>
       <script type="text/javascript">
           $(document).ready(function () {
               
                $('#Device_List').SumoSelect({ search: true, searchText: 'Enter here.' ,placeholder: 'Select Devices', selectAll: true });
              
           });
           </script> 
</body>
</html>
