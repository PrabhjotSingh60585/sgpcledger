<%@ page language="C#" autoeventwireup="true" inherits="ERP_Error_log, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Realtime - Error Logs List</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />   
    <link href="css_new/bootstrap-icons.min.css" rel="stylesheet" />
</head>
<body>
    <div class="right-content">
    <form id="form1" runat="server">
        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />
        <!-- Page Content -->
        <div class="main-panel">
            <div class="content">
                <div class="container-fluid" id="branchlist" runat="server">              
                    <div class="card rounded bg-white border-0 custom-card" id="errorlist" runat="server">
                    <div class="card-header card-header-primary d-flex justify-content-between align-items-center">
                        <h4 class="card-title mb-0 text-white">
                            <asp:Label ID="lblListofDesignations" runat="server" Text="<i class='bi bi-card-list'></i> Error Logs List"/> 
                        </h4>
                        <span class="badge-match">
                            <asp:Label ID="lblTotalRecords" runat="server" />
                        </span>
                    </div>
                        <div class="card-body">
                               <div class="d-flex align-items-center justify-content-end gap-2">
                              <asp:Button ID="Btn_delete" runat="server" type="danger" Text="Delete All Logs"  
                                    class="btn btn-success mr-20" OnClick="Btn_delete_Click" Visible="False" />


                             <asp:LinkButton ID="BtnDel" runat="server" 
                                    CssClass="btn btn-danger mr-2 d-flex align-items-center"
                                    OnClick="BtnDel_Click">
                                    <i class="bi bi-house"></i>&nbsp; Home
                                </asp:LinkButton>

                                    <asp:LinkButton ID="Button1" runat="server" CssClass="btn btn-outline-danger d-flex align-items-center"
                                        OnClick="Button1_Click">
                                        <i class="bi bi-x-circle"></i>&nbsp; Close
                                    </asp:LinkButton>
                            </div>
                            </div>
                                 <asp:GridView ID="Grid1" runat="server" AutoGenerateColumns="False"
                                       AllowSorting="false" ClientIDMode="Static" AllowPaging="true" PageSize="20" 
                                GridLines="Both" BorderStyle="Solid" BorderWidth="1px" BorderColor="Black"                               
                                 class="table-responsive custom-table" OnPageIndexChanging="Grid1_PageIndexChanging">

                        <HeaderStyle />
                        <RowStyle  />
                        <AlternatingRowStyle  />

                            <Columns>                              
                                <asp:BoundField DataField="Command_Name" HeaderText="Command Name" />
                                <asp:BoundField DataField="Error_Name" HeaderText="Error Details" />
                                <asp:BoundField DataField="On_Date" HeaderText="On Date" />
                        
                                </Columns>

                            <PagerTemplate>
                                <div class="pager">
                                    <asp:LinkButton ID="lnkFirst" runat="server" CommandName="Page" CommandArgument="First">First</asp:LinkButton>
                                    &nbsp;
                                    <asp:LinkButton ID="lnkPrev" runat="server" CommandName="Page" CommandArgument="Prev">Prev</asp:LinkButton>
                                    &nbsp;
                                    Page <asp:Label ID="lblCurrentPage" runat="server"></asp:Label>
                                    of <asp:Label ID="lblTotalPages" runat="server"></asp:Label>
                                    &nbsp;
                                    <asp:LinkButton ID="lnkNext" runat="server" CommandName="Page" CommandArgument="Next">Next</asp:LinkButton>
                                    &nbsp;
                                    <asp:LinkButton ID="lnkLast" runat="server" CommandName="Page" CommandArgument="Last">Last</asp:LinkButton>
                                </div>
                            </PagerTemplate>
                        </asp:GridView>       
                          
                          
                        
                    </div>

                </div>
            </div>
        </div>

        <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />    
    </form>
    </div>   
</body>
</html>
