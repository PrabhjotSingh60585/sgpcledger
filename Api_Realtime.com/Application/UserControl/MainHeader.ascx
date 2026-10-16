<%@ Control Language="C#" AutoEventWireup="true" CodeFile="MainHeader.ascx.cs" Inherits="UserControl_MainHeader" %>
<link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet" />
<link href="../css_new/bootstrap.min.css" rel="stylesheet" />
<link href="../css_new/new-custom.css" rel="stylesheet" />
<header class="header-container">
  <nav class="navbar navbar-expand-lg bg-body-tertiary">
    <div class="container-fluid section-x-gutter">
      <a class="navbar-brand" href="#">
        <div class="logo">
          <img src="images/logo.png" alt="Realtime Logo" />
        </div>
      </a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarSupportedContent" aria-controls="navbarSupportedContent" aria-expanded="false" aria-label="Toggle navigation">
        <span class="navbar-toggler-icon"></span>
      </button>
      <div class="collapse navbar-collapse" id="navbarSupportedContent">
        <ul class="navbar-nav me-auto mb-2 mb-lg-0">
          <li class="nav-item">
            <a class="nav-link active" aria-current="page" href="../Default.aspx">Home</a>
          </li>
          <li class="nav-item">
            <a class="nav-link" href="../CreateAccount.aspx">Sign Up</a>
          </li>
         <%-- <li class="nav-item">
            <a class="nav-link" href="../ERP_NewPrice.aspx">Pricing</a>
          </li>--%>
          
        </ul>
        <div class="d-flex align-content-center gap-2 info">
          <div class="contact-info align-content-center">
            <span>
              <i class="fa-regular fa-envelope"></i> info@onlinerealsoft.com </span>
              <a href="tel:+918860606565" class="support-btn">
              <i class="fa-solid fa-phone"></i> Support No : +91 88-6060-6565 </a>
          </div>
             <a class="btn btn-primary m-2"  runat="server" id="login">Login</a>
        </div>
      </div>
    </div>
  </nav>
</header>
<script src="../Js_new/bootstrap.bundle.min.js"></script>