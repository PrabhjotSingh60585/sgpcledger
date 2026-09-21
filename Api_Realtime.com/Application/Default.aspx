<%@ page language="C#" autoeventwireup="true" inherits="Default, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MainHeader.ascx" TagPrefix="uc" TagName="MainHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head runat="server">
    <title>Index</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap" rel="stylesheet" />
    <link href="../css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="../css_new/new-custom.css" rel="stylesheet" />
    <style>
        body {
            margin-left: 0 !important;
        }
    </style>
</head>
<body>
    <uc:MainHeader ID="MainHeader2" runat="server" />
    <main class="main-container">
    <section class="py-5 bg-light">
     <div class="container-fluid">
       <div class="row align-items-center">
         <div class="col-lg-6 text-center">
           <h1 class="display-4 fw-bold text-dark mb-4"> Biometrics Machines Integration with Third Party Software & <span class="text-primary">HRMS</span>
           </h1>
           <p class="fs-5 text-muted mb-4"> Integrating Realtime biometric devices   with HRMS or any other third-party software ensures accurate and real-time attendance tracking. The integration method depends on the device capabilities,   and the target software’s APIs. </p>
           <div class="d-flex flex-column flex-sm-row gap-3 mb-3 justify-content-center">        
           </div>
           <div></div>
         </div>
         <div class="col-lg-6 text-center">
           <%--<img src="https://d27snf008ywx0f.cloudfront.net/wp-content/uploads/2025/01/Group-1410083215-3.webp" alt="HR Dashboard" class="img-fluid rounded" />--%>
        <img src="Image/Mian1.png" alt="HR Dashboard" class="img-fluid rounded" />
             </div>
       </div>
     </div>
   </section>
   <section class="py-5 bg-white section-x-gutter section-y-gutter">
     <div class="container-fluid">
       <div class="row text-center g-4">
         <div class="col-6 col-md-3">
           <div class="d-flex align-items-center justify-content-center">
             <img src="Image/erp.png" width="48" height="49" class="me-2" />
             <div>
               <h3 class="fw-bold text-start mb-0">100+</h3>
               <h5 class="text-muted">ERP</h5>
             </div>
           </div>
         </div>
         <div class="col-6 col-md-3">
           <div class="d-flex align-items-center justify-content-center">
            <img src="Image/coronavirus.png" width="48" height="49" class="me-2" />
             <div>
               <h3 class="fw-bold text-start  mb-0">15+</h3>
               <h5 class="text-muted">Country</h5>
             </div>
           </div>
         </div>
         <div class="col-6 col-md-3">
           <div class="d-flex align-items-center justify-content-center">
              <img src="Image/up-time.png" width="48" height="49" class="me-2" />
             <div>
               <h3 class="fw-bold text-start  mb-0">99.99%</h3>
               <h5 class="text-muted">Server up Time</h5>
             </div>
           </div>
         </div>
         <div class="col-6 col-md-3">
           <div class="d-flex align-items-center justify-content-center">
              <img src="Image/cooperation.png" width="48" height="49" class="me-2" />
             <div>
               <h3 class="fw-bold text-start  mb-0">2000+</h3>
               <h5 class="text-muted">Business Partner</h5>
             </div>
           </div>
         </div>
       </div>
      </div>
       <div class="d-flex justify-content-center">
         <img src="Image/1366-x-280-1024x210.png" height="280" width="1366" />
       </div>
   </section>
   
    </main>
     <uc:MainFooter ID="MainFooter1" runat="server" />
</body>
</html>
