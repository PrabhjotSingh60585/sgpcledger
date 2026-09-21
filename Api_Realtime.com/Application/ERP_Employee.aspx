<%@ page language="C#" autoeventwireup="true" enableeventvalidation="false" inherits="ERP_Employee, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Employee Details</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />  
    <script src="Js_new/jquery-3.6.0.min.js"></script>
    <script src="Js_new/bootstrap.bundle.min.js"></script>
</head>
<body>
    <form id="form1" runat="server">
        <asp:ScriptManager ID="ScriptManager1" runat="server" />
        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />

        <!-- Employee Add/Edit Modal -->
<div class="modal fade" id="empModal" tabindex="-1">
    <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">

            <div class="modal-header bg-primary text-white">
                <h5 class="modal-title">
                    <asp:Label ID="lblModalTitle" runat="server" Text="Add Employee"></asp:Label>
                </h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>

            <div class="modal-body">
                <asp:HiddenField ID="hfBiometricId" runat="server" />

                <div class="mb-2">
                    <label>Biometric Id</label>
                    <asp:TextBox ID="txtBiometricId" runat="server" CssClass="form-control" onkeypress="return event.charCode >= 48 && event.charCode <= 57" MaxLength="10"/>
                </div>

                <div class="mb-2">
                    <label>Emp-Code</label>
                    <asp:TextBox ID="txtCardNo" runat="server" CssClass="form-control" />
                </div>

                <div class="mb-2">
                    <label>Employee Name</label>
                    <asp:TextBox ID="txtEmpName" runat="server" CssClass="form-control" />
                </div>
            </div>

            <div class="modal-footer">
                <asp:Label ID="lblMsg" runat="server" CssClass="text-danger me-auto"></asp:Label>
                <asp:Button ID="btnSave" runat="server" 
                    Text="Save" CssClass="btn btn-success" OnClick="btnSave_Click"/>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                    Close
                </button>
            </div>

        </div>
    </div>
</div>

    <div class="main-panel">
        <div class="content">
            <div class="container-fluid" id="branchlist" runat="server">
                <!-- Machine List Grid -->
                <div class="card rounded bg-white border-0 custom-card" id="employeeList" runat="server">
                    <div class="card-header card-header-primary d-flex justify-content-between align-items-center">
                        <h4 class="card-title mb-0 text-white">
                          <asp:Label ID="lblListofEmployee" runat="server" Text="<i class='bi bi-card-list'></i> List of Employee"/> 
                        </h4>
                         <div class="ms-auto d-flex align-items-center gap-2">
                           
                            <asp:LinkButton ID="lnkGeneratePDF" runat="server" CssClass="btn btn-link p-0"
                                 OnClick="lnkGeneratePDF_Click" ToolTip="Generate Employee List (PDF)">
                                <i class="bi bi-file-earmark-pdf-fill" style="color:red; font-size:18px;"></i>                              
                            </asp:LinkButton>
                         
                            <asp:LinkButton ID="lnkGenerateWord" runat="server" CssClass="btn btn-link p-0"
                                 OnClick="lnkGenerateWord_Click" ToolTip="Generate Employee List (Word)">
                                <i class="bi bi-file-earmark-word-fill" style="color:blue; font-size:18px;"></i>                               
                            </asp:LinkButton>
                      
                            <asp:LinkButton ID="lnkGenerateExcel" runat="server" CssClass="btn btn-link p-0"
                                 OnClick="lnkGenerateExcel_Click" ToolTip="Generate Employee List (.csv)">
                                <i class="bi bi-file-earmark-excel-fill" style="color:green; font-size:18px;"></i>                               
                            </asp:LinkButton>
                        <span class="badge-match">
                            <asp:Label ID="lblTotalRecords" runat="server" />
                        </span>
                    </div>
                        </div>
                    <div class="card-body">
                        <div class="d-flex align-items-center justify-content-between">
                           <asp:TextBox ID="txtSearch" runat="server" CssClass="form-control" type="search" placeholder="Search Employee" Width="450px" />
                            <div class="d-flex align-items-center gap-2">  
                                <asp:FileUpload ID="fuCSV" runat="server"
                                    CssClass="form-control"
                                    Style="max-width:280px" />
   
                                <asp:Button ID="btnUploadCSV" runat="server"
                                    Text="Upload CSV"
                                    CssClass="btn btn-danger mr-2"
                                    OnClick="btnUploadCSV_Click" />

                            </div>
                             <div class="d-flex align-items-center justify-content-between gap-2">
                              <button id="BtnAdd" runat="server" onserverclick="BtnAdd_Click" class="btn btn-danger mr-2" title="Add New Machine">
                                <i class="bi bi-plus-lg"></i> Add</button>
                            <asp:LinkButton ID="BtnDel" runat="server" 
                                CssClass="btn btn-outline-danger mr-2" 
                                OnClick="BtnDel_Click" ToolTip="Delete Selected Employee"
                                OnClientClick="return checkDeleteSelection();">
                                <i class="bi bi-trash"></i> Delete
                            </asp:LinkButton>

                            <button id="Button1" runat="server" onserverclick="Button1_Click" class="btn btn-outline-danger" title="Close Employee List">
                                <i class="bi bi-x-circle"></i> Close
                            </button>
                         </div>
                        </div>
                      </div>
                       <asp:GridView ID="Grid1" runat="server" AutoGenerateColumns="False"
                                DataKeyNames="BiometricId" AllowSorting="false" ClientIDMode="Static"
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
                          <asp:TemplateField>
                                    <HeaderStyle HorizontalAlign="Center" />
                                    <ItemStyle HorizontalAlign="Center" />

                                    <HeaderTemplate>
                                        <asp:CheckBox ID="chkAll" runat="server"
                                            onclick="toggleSelectAll(this);" />
                                    </HeaderTemplate>

                                    <ItemTemplate>
                                        <asp:CheckBox ID="cbRows" runat="server" />
                                    </ItemTemplate>
                                </asp:TemplateField>
                            <asp:BoundField DataField="BiometricId" HeaderText="Biometric Id"/>
                            <asp:BoundField DataField="Cardno" HeaderText="Employee Code"/>
                            <asp:BoundField DataField="EmpName" HeaderText="Employee Name"/>                          
                       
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

               
            </div>
        </div>
    </div>
  <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />
         <script type="text/javascript">
             function openEmpModal() {
                 var modal = new bootstrap.Modal(document.getElementById('empModal'));
                 modal.show();
             }

             function closeEmpModal() {
                 var modalEl = document.getElementById('empModal');
                 var modal = bootstrap.Modal.getInstance(modalEl);
                 if (modal) modal.hide();
             }
         </script>

        <script type="text/javascript">
            function checkDeleteSelection() {
                var grid = document.getElementById('<%= Grid1.ClientID %>');
                var checkboxes = grid.querySelectorAll("input[type='checkbox']");
                var isChecked = false;

                for (var i = 0; i < checkboxes.length; i++) {
                    if (checkboxes[i].checked) {
                        isChecked = true;
                        break;
                    }
                }

                if (!isChecked) {
                    alert("Please select at least one record to delete.");
                    return false;   
                }

                return confirm("Are you sure you want to delete selected records?");
            }
        </script>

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
     function toggleSelectAll(source) {
         var grid = document.getElementById('<%= Grid1.ClientID %>');
         var checkboxes = grid.getElementsByTagName("input");

         for (var i = 0; i < checkboxes.length; i++) {
             if (checkboxes[i].type === "checkbox" &&
                 checkboxes[i].id.indexOf("cbRows") > -1) {
                 checkboxes[i].checked = source.checked;
             }
         }
     }
 </script>
</body>
</html>