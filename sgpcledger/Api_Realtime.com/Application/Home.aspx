<%@ page language="C#" autoeventwireup="true" inherits="Home, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MainHeader.ascx" TagPrefix="uc" TagName="MainHeader" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Attendance Dashboard</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />
    <style>
        .machine-connection-table .table-responsive.p-0.custom-table {
           overflow: hidden;
        }

        .table-responsive.custom-table tr th, .table-responsive.custom-table tr th{
             min-width: 150px !important;
        }

         .table-responsive.custom-table tr th:nth-child(2){
             min-width: 180px !important;
        }
         .table-responsive.custom-table tr th:nth-child(3),.machine-connection-table .table-responsive.custom-table tr th:last-child{
             min-width: 150px !important;
        }


        .machine-connection-table .table-responsive.custom-table tr th:first-child {
            min-width: 50px !important;
            max-width: 50px !important;
        }

        .card.flex-fill{
           height:100%;
        }
    </style>
    <script src="Js_new/jquery-3.6.0.min.js"></script>     
    <script src="Js_new/chart.js"></script> 
  


</head>
<body>
     <form id="form1" runat="server">
           <uc:MenuHeader ID="MainHeader" runat="server" />
         <asp:ScriptManager ID="ScriptManager1" runat="server" />
    <div class="container-fluid right-content">
                <!-- Welcome Wrap -->
                <div class="card border-0">
                    <div class="card-body d-flex align-items-center justify-content-between flex-wrap pb-1">
                        <div class="d-flex align-items-center mb-3">
                            <span class="avatar avatar-xl flex-shrink-0">
                                <img src="images/profile-icon.png" class="rounded-circle" alt="img" height="60" width="60">
                            </span>
                            <div class="ms-3">
                                <h3 class="mb-2">Welcome Back,  <asp:Label ID="LblUser" runat="server" Font-Bold="true" Font-Italic="true" Font-Size="Medium"/></h3>
                     
                            </div>
                        </div>
                       
                    </div>
                </div>
                <!-- /Welcome Wrap -->

       
                
   
       <div class="row">

  <div class="col-xxl-7 col-xl-6 col-lg-12 col-md-12 machine-connection-table">
    <div class="card flex-fill">
      <div class="card-header">
       <h5 class="fw-bold text-primary d-flex align-items-center mb-1" style="line-height: 1.1; padding: 3px 0;">
    <i class="bi bi-cloud-check me-2" style="font-size:18px;"></i>
    Machine Connection Status Data</h5>

      </div>
      <div class="card-body card-grid-area ">
        <!-- scrollable grid wrapper -->
        <div class="grid-wrapper">
          <div class="table-responsive p-0 custom-table">
            <asp:GridView ID="Grid1" runat="server" AutoGenerateColumns="false"
                CssClass="table custom-table" OnRowDataBound="Grid1_RowDataBound">
              <Columns>
                <asp:BoundField DataField="S.N." HeaderText="S.N."  />
                <asp:TemplateField HeaderText="Machine Info" ControlStyle-BorderWidth="100px">
                  <ItemTemplate>
                    <%#   Eval("Location") %>
                  </ItemTemplate>
                </asp:TemplateField>
                <asp:BoundField DataField="totalpunch" HeaderText="Logs"   />
                <asp:BoundField DataField="LastStatus" HeaderText="Last Punching Time" />
                <asp:TemplateField HeaderText="Connected Status" ItemStyle-CssClass="text-center">
                  <ItemTemplate> 
                    <asp:Image ID="imgMachineStatus" ImageUrl="/images/redon.png" runat="server" CssClass="status-icon" Width="20px" />
                  </ItemTemplate>
                </asp:TemplateField>
              </Columns>
            </asp:GridView>  
          </div>    
        </div>      
      </div> 
    </div> 
  </div>

  <div class="col-xxl-5 col-xl-6 col-lg-12 col-md-12 punch-data">
    <div class="card">
    <div class="card-header">
        <h5 class="fw-bold text-primary d-flex align-items-center mb-1" style="line-height:1.1;">
            <i class="bi bi-database me-2"></i>
            Machine Connection Overview
        </h5>

        <div style="margin-top:6px; display:flex; justify-content:space-between; align-items:center;">
            <button id="legendPrev" type="button" class="btn btn-sm btn-danger">Prev</button>
            <span id="legendPageInfo" class="mx-2"></span>
            <button id="legendNext" type="button" class="btn btn-sm btn-danger">Next</button>
        </div>
    </div>

    <div class="card-body" style="padding:10px;">
        <div style="display:flex; gap:12px; align-items:flex-start;">

            <!-- Chart -->
            <div style="flex:1 1 auto; min-width:220px; height:420px;">
                <canvas id="machineChart"></canvas>
            </div>

            <!-- Custom Legend -->
            <div style="width:220px; max-height:300px; overflow:hidden;">
                <ul id="machineLegend" style="list-style:none; padding:0; margin:0; font-size:13px;"></ul>
            </div>

        </div>
    </div>


      <div class="card-header">
        <h5 class="fw-bold text-primary d-flex align-items-center mb-1" style="line-height: 1.1; padding: 3px 0;">
    <i class="bi bi-database me-2" style="font-size:18px;"></i>
    Device Command Status </h5>

      </div>
      <div class="card-body gps-card-body">
      <div class="table-responsive p-1" style="max-height: 350px; overflow-y: scroll">
            <asp:GridView ID="GridView1" runat="server" class="table custom-table"
                AutoGenerateColumns="False" CellPadding="0" >
                <Columns>
                   
                  
                    <asp:BoundField DataField="device_id" HeaderText="DeviceSrno" SortExpression="Machine Model">
                        <ItemStyle CssClass="gItmTxt" HorizontalAlign="Left" Height="21px" Width="100px"
                            Wrap="true" />
                        <HeaderStyle CssClass="tdsubcellheadingfont" ForeColor="Black" Height="21px" HorizontalAlign="Left"
                            Width="80px" Wrap="False" />
                        <FooterStyle Width="80px" Wrap="False" />
                    </asp:BoundField>
                    <asp:BoundField DataField="cmd_code" HeaderText="Request Name" SortExpression=" Model">
                        <ItemStyle CssClass="gItmTxt" HorizontalAlign="Left" Height="21px" Width="100px"
                            Wrap="true" />
                        <HeaderStyle CssClass="tdsubcellheadingfont" ForeColor="Black" Height="21px" HorizontalAlign="Left"
                            Width="100px" Wrap="False" />
                        <FooterStyle Width="100px" Wrap="False" />
                    </asp:BoundField>

                       <asp:BoundField DataField="return_code" HeaderText="Result" SortExpression=" Model">
                        <ItemStyle CssClass="gItmTxt" HorizontalAlign="Left" Height="21px" Width="100px"
                            Wrap="true" />
                        <HeaderStyle CssClass="tdsubcellheadingfont" ForeColor="Black" Height="21px" HorizontalAlign="Left"
                            Width="100px" Wrap="False" />
                        <FooterStyle Width="100px" Wrap="False" />
                    </asp:BoundField>                  
                     <asp:BoundField DataField="update_time" HeaderText="update_time" SortExpression=" Model">
                        <ItemStyle CssClass="gItmTxt" HorizontalAlign="Left" Height="21px" Width="100px"
                            Wrap="true" />
                        <HeaderStyle CssClass="tdsubcellheadingfont" ForeColor="Black" Height="21px" HorizontalAlign="Left"
                            Width="100px" Wrap="False" />
                        <FooterStyle Width="100px" Wrap="False" />
                    </asp:BoundField>
             
                </Columns>
            </asp:GridView>
        </div>

         </div>
          </div>
    </div>
  </div>
</div> 

        <uc:MainFooter ID="MainFooter1" runat="server" />
    </form>
  
<script type="text/javascript">
    let machineChart;
    let legendPage = 0;
    const itemsPerPage = 6;

    $(document).ready(function () {

        if (!machineData || machineData.length === 0) return;

        const labels = machineData.map(x => x.location);
        const values = machineData.map(x => x.count);

        const colors = labels.map((_, i) =>
            ["#2b9af3", "#4caf50", "#ff9800", "#9c27b0",
                "#00bcd4", "#ffc107", "#ff5722"][i % 7]
        );

        const ctx = document.getElementById("machineChart").getContext("2d");

        machineChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: colors
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "40%",
                plugins: {
                    legend: { display: false },   
                    tooltip: {
                        callbacks: {
                            label: function (ctx) {
                                return ctx.label + ": " + ctx.parsed + " Logs";
                            }
                        }
                    }
                }
            }
        });

        renderLegend();
    });

    function renderLegend() {

        const start = legendPage * itemsPerPage;
        const end = start + itemsPerPage;

        const legend = $("#machineLegend");
        legend.empty();

        machineChart.data.labels.slice(start, end).forEach((label, i) => {

            const color = machineChart.data.datasets[0].backgroundColor[start + i];
            const value = machineChart.data.datasets[0].data[start + i];

            legend.append(`
                <li style="display:flex; align-items:center; margin-bottom:6px;">
                    <span style="width:12px; height:12px; background:${color}; display:inline-block; margin-right:8px;"></span>
                    <span>${label} (${value})</span>
                </li>
            `);
        });

        $("#legendPageInfo").text(
            `Page ${legendPage + 1} / ${Math.ceil(machineChart.data.labels.length / itemsPerPage)}`
        );

        $("#legendPrev").prop("disabled", legendPage === 0);
        $("#legendNext").prop("disabled", end >= machineChart.data.labels.length);
    }

    $("#legendPrev").click(function () {
        if (legendPage > 0) {
            legendPage--;
            renderLegend();
        }
    });

    $("#legendNext").click(function () {
        if ((legendPage + 1) * itemsPerPage < machineChart.data.labels.length) {
            legendPage++;
            renderLegend();
        }
    });
</script>


</body>
</html>