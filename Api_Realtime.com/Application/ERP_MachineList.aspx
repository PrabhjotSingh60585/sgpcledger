<%@ page language="C#" autoeventwireup="true" enableeventvalidation="false" inherits="ERP_MachineList, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Machine Details</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />     
     
    <%-- <script type="text/javascript">
        var txttext = document.getElementById("<%= CboBranch.ClientID %>").value;
            if (txttext == "") {
                alert("Please Enter Create Branch First");
                document.getElementById("<%= CboBranch.ClientID %>").focus();
            return false;
        }
    </script>--%>
</head>
<body>
    <form id="form1" runat="server">

        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />
    <div class="main-panel">
        <div class="content">
            <div class="container-fluid" id="branchlist" runat="server">
                <!-- Machine List Grid -->
                <div class="card rounded bg-white border-0 custom-card" id="machineList" runat="server">
                    <div class="card-header card-header-primary d-flex justify-content-between align-items-center">
                        <h4 class="card-title mb-0 text-white">
                          <asp:Label ID="lblListofMachine" runat="server" Text="<i class='bi bi-card-list'></i> List of Machine"/> 
                        </h4>
                         <div class="ms-auto d-flex align-items-center gap-2">
                           
                            <asp:LinkButton ID="lnkGeneratePDF" runat="server" CssClass="btn btn-link p-0"
                                OnClick="lnkGeneratePDF_Click" ToolTip="Generate Machine List (PDF)">
                                <i class="bi bi-file-earmark-pdf-fill" style="color:red; font-size:18px;"></i>
                            </asp:LinkButton>
                         
                            <asp:LinkButton ID="lnkGenerateWord" runat="server" CssClass="btn btn-link p-0"
                                OnClick="lnkGenerateWord_Click" ToolTip="Generate Machine List (Word)">
                                <i class="bi bi-file-earmark-word-fill" style="color:blue; font-size:18px;"></i>
                            </asp:LinkButton>
                      
                            <asp:LinkButton ID="lnkGenerateExcel" runat="server" CssClass="btn btn-link p-0"
                                OnClick="lnkGenerateExcel_Click" ToolTip="Generate Machine List (Excel)">
                                <i class="bi bi-file-earmark-excel-fill" style="color:green; font-size:18px;"></i>
                            </asp:LinkButton>
                        <span class="badge-match">
                            <asp:Label ID="lblTotalRecords" runat="server" />
                        </span>
                    </div>
                        </div>
                    <div class="card-body">
                        <div class="d-flex align-items-center justify-content-between mb-3">
                           <asp:TextBox ID="txtSearch" runat="server" CssClass="form-control" type="search" placeholder="Search Machine" Width="450px" />
                             <div class="d-flex align-items-center justify-content-between gap-2">
                              <button id="BtnAdd" runat="server" onserverclick="BtnAdd_Click" class="btn btn-danger mr-2" title="Add New Machine">
                                <i class="bi bi-plus-lg"></i> Add</button>
                            <asp:LinkButton ID="BtnDel" runat="server" 
                                CssClass="btn btn-outline-danger mr-2" 
                                OnClick="BtnDel_Click" ToolTip="Delete Selected Machine"
                                OnClientClick="return confirm('Are you sure you want to delete selected records?');">
                                <i class="bi bi-trash"></i> Delete
                            </asp:LinkButton>

                            <button id="Button1" runat="server" onserverclick="Button1_Click" class="btn btn-outline-danger" title="Close Machine List">
                                <i class="bi bi-x-circle"></i> Close
                            </button>
                         </div>
                        </div>
                      
                       <asp:GridView ID="Grid1" runat="server" AutoGenerateColumns="False"
                                DataKeyNames="MachineId" AllowSorting="false" ClientIDMode="Static"
                                AllowPaging="true" PageSize="20" 
                                GridLines="Both" BorderStyle="Solid" BorderWidth="1px" BorderColor="Black"
                                OnPageIndexChanging="Grid1_PageIndexChanging" 
                                OnRowCommand="Grid1_RowCommand"
                                OnRowDataBound="Grid1_RowDataBound"
                                class="table-responsive custom-table">
                        <HeaderStyle />
                        <RowStyle />
                        <AlternatingRowStyle />
                        <Columns>
                           <asp:TemplateField HeaderText="Select">
                            <HeaderStyle HorizontalAlign="Center" />
                            <ItemStyle HorizontalAlign="Center" />
                            <ItemTemplate>
                                <asp:CheckBox ID="cbRows" runat="server"/>
                            </ItemTemplate>
                        </asp:TemplateField>
                            <asp:BoundField DataField="MachineNo" HeaderText="Machine No."/>
                            <asp:BoundField DataField="MachineType" HeaderText="Machine Model"/>
                            <asp:BoundField DataField="MachineIp" HeaderText="Machine Serial No."/>
                            <asp:BoundField DataField="pwd" HeaderText="Device Name"/>
                            <asp:BoundField DataField="in_out" HeaderText="Device In/Out Mode"/>
                       
                              <asp:TemplateField HeaderText="">
                            <ItemStyle HorizontalAlign="Center" Width="30px" />
                            <ItemTemplate>
                                <asp:Image ID="imgEdit" runat="server" 
                                    ImageUrl="~/images/erp_edit.png" 
                                    AlternateText="Edit" 
                                    ToolTip="Edit" 
                                    Width="30px" Height="20px" />
                            </ItemTemplate>
                        </asp:TemplateField>
                        </Columns>
                        <PagerTemplate>
                        <div class="pager">
                            <asp:LinkButton ID="lnkFirst" runat="server" CommandName="Page" CommandArgument="First">First</asp:LinkButton>
                            &nbsp;
                            <asp:LinkButton ID="lnkPrev" runat="server" CommandName="Page" CommandArgument="Prev">Prev</asp:LinkButton>
                            &nbsp;

                            Page <asp:Label ID="lblCurrentPage" runat="server"></asp:Label> of <asp:Label ID="lblTotalPages" runat="server"></asp:Label>
                            &nbsp;

                            <asp:LinkButton ID="lnkNext" runat="server" CommandName="Page" CommandArgument="Next">Next</asp:LinkButton>
                            &nbsp;
                            <asp:LinkButton ID="lnkLast" runat="server" CommandName="Page" CommandArgument="Last">Last</asp:LinkButton>
                        </div>
                    </PagerTemplate>
                    </asp:GridView>                       
                    </div>
                </div>

                <!-- Machine Form -->
                <div class="card rounded bg-white border-0 custom-card" id="machine" runat="server" visible="false">
                    <div class="card-header card-header-primary d-flex justify-content-between align-items-center">
                        <h4 class="card-title">                            
                             <asp:Label ID="lbloldsrno" runat="server" Text="" Visible="false"></asp:Label>
                            <asp:Label ID="lblLoanFormTitle" runat="server" Text="<i class='bi bi-pencil-square'></i> Add / Edit Machine"></asp:Label>
                            &nbsp;&nbsp;&nbsp; <asp:Label ID="Label1" runat="server" Text=""></asp:Label>
                        </h4>
                    </div>
                   <div class="card-body">
                       <div class="d-flex align-items-center justify-content-end gap-2">
                       <button id="cmdsave" runat="server" onserverclick="cmdsave_Click" class="btn btn-danger">
                            <i class="bi bi-save"></i> Save
                        </button>

                        <button id="cmdcancel" runat="server" onserverclick="cmdcancel_Click" class="btn btn-outline-danger">
                            <i class="bi bi-x-circle"></i> Cancel
                        </button>
                    </div>
                   <div class="card-body ">
                                <div class="row">
                                    
                                    <div class="col-8">


                                    <div class="row">
    <div class="col-md-7">
        <div class="row">
            <div class="col-md-6 mb-10">
                <asp:Label ID="Label39" runat="server" Text="Machine No"></asp:Label>
                <span class="text-danger"> *</span>
                <asp:TextBox ID="txtmachineno" runat="server" MaxLength="5" CssClass="form-control" Width="300px"></asp:TextBox>
            </div>
            <div class="col-md-6 mb-10">
                <asp:Label ID="lblMachineType" runat="server" Text="Machine Type"></asp:Label>
                <asp:DropDownList ID="cbomachinetype" runat="server" CssClass="form-control" Width="300px" AutoPostBack="True" OnSelectedIndexChanged="cbomachinetype_SelectedIndexChanged"></asp:DropDownList>
            </div>
        </div>
        <div class="row">
            <div class="col-md-6 mb-10">
                <asp:Label ID="Label38" runat="server" Text="Serial No"></asp:Label>
                <asp:TextBox ID="txtmachineip" runat="server" CssClass="form-control" Width="300px"></asp:TextBox>
            </div>
            <div class="col-md-6 mb-10 d-none ">
                <asp:Label ID="lblPortNo" runat="server" Text="Server Port No."></asp:Label>
                <asp:TextBox ID="txtportno" runat="server" CssClass="form-control" Width="300px"></asp:TextBox>
            </div>
        </div>
        <div class="row">
            <div class="col-md-6 mb-10">
                <asp:Label ID="lblMachineName" runat="server" Text="Machine Name"></asp:Label>
                <asp:TextBox ID="txtpwd" runat="server" CssClass="form-control" Width="300px" MaxLength="40"></asp:TextBox>
            </div>
            <div class="col-md-6 mb-10 d-none ">
                <asp:Label ID="lblBranchName" runat="server" Text="Branch Name"></asp:Label>
                <span class="text-danger"> *</span>
                <asp:DropDownList ID="CboBranch" runat="server" CssClass="form-control" Width="300px" OnSelectedIndexChanged="CboBranch_SelectedIndexChanged"></asp:DropDownList>
            </div>
        </div>
        <div class="row">
           <div class="col-md-6 mb-10"  >                
                <asp:Label ID="lblInOutOnlyforAccessControl" runat="server" Text="In/Out Only for Access Control"></asp:Label>
                <asp:DropDownList ID="DropDownList1" runat="server" CssClass="form-control" Width="300px">
                    <asp:ListItem>In</asp:ListItem>
                    <asp:ListItem>Out</asp:ListItem>
                    <asp:ListItem>In/Out</asp:ListItem>
                </asp:DropDownList>              
            </div>                                                     
            <div class="col-md-6 mb-10">                            
                                                                               
               <asp:Label ID="lblSelectCountrieTimeZone" runat="server" Text="Select country time zone"></asp:Label><span
                          class="text-danger"> *</span>
               <asp:DropDownList ID="DropDownList2" runat="server" AutoPostBack="True"
                            CssClass="form-control" AppendDataBoundItems="true" width="300px">
                <asp:ListItem Text="Select a TimeZone" Value="Default value" />
                             </asp:DropDownList>                                         
                                           </div>    
                                        </div>
                                    </div>
                                 <div class="col-md-5">
                                    

                                                   </div>
                                                  </div>                                
                                                </div>
                                        
                                    <div class="col-4">
                                        <img src="/DeviceModel/Pafis/Pro1800.jpg" id="productimg" class="img-fluid img-thumbnail" alt="Product Image"  
                                            style="width:200px; height: 200px;" runat="server" visible="false" />
                                    </div>
                                </div>
                </div></div>
                </div>
            </div>
        </div>
    </div>
  <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />

    </form>
 <script type="text/javascript">
     document.getElementById('<%= txtSearch.ClientID %>').addEventListener('input', function () {
    const searchTerm = this.value.toLowerCase();
    const grid = document.getElementById('<%= Grid1.ClientID %>');
      const rows = grid.getElementsByTagName('tr');

      for (let i = 1; i < rows.length; i++) { 
          const cells = rows[i].getElementsByTagName('td');
          let matchFound = false;

          for (let j = 0; j < cells.length; j++) {
              if (cells[j].textContent.toLowerCase().includes(searchTerm)) {
                  matchFound = true;
                  break;
              }
          }

          rows[i].style.display = matchFound ? '' : 'none';
      }
  });
 </script>  
    <script type="text/javascript">
        document.getElementById('machinesearch').addEventListener('input', function () {
            const searchTerm = this.value.toLowerCase();           
            const items = document.querySelectorAll('#txtDeviceId input[type="checkbox"]');
            items.forEach(checkbox => {
                const label = checkbox.parentElement;
                const labelText = label.textContent.toLowerCase();             
                label.style.display = labelText.includes(searchTerm) ? '' : 'none';
            });
        });
</script>
</body>
</html>