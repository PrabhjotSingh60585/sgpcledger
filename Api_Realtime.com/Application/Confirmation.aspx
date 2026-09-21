<%@ page language="C#" autoeventwireup="true" inherits="Confirmation, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>


 <!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Confirmation</title>
    <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />   
    <link href="css_new/bootstrap-icons.min.css" rel="stylesheet" />
    <style>
        .page-body-wrapper {
            width: 40%;
            margin-top: 100px;
        }
        
    </style>
</head>
<body>

<div class="right-content">    
        <form id="form1" runat="server">
    <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />

      <div class="main-panel">
        <div class="content">
   
   
        <div class="main-panel">
            <div class="content-wrapper">
                <div class="main-panel confirm-modal">
                    <div class="row justify-content-center">
                        <div class="col-lg-12 col-md-12" style="width:auto;">
                            <div class="confirmBox">
                                <div>
                          <div class="check-box-content">
                              <img src="images/Success Check.gif" alt="Not Found"   class="check-box-gif" />
                               <svg viewBox="0 0 52 52">
                                <circle class="checkmark-circle" cx="26" cy="26" r="25" fill="none"/>
                                <path class="checkmark-check" fill="none" d="M14 27l7 7 17-17"/>
                              </svg>
                          </div>
                            <div class="conHeading heading-4">
                                    <span><asp:Literal ID="Literal1" runat="server"></asp:Literal></span>
                                </div>
                                <div class="backBtn">
                                    <asp:Button ID="btnuser" runat="server" Text="Ok" 
                                                OnClick="btnuser_Click"
                                                CssClass="btn btn-primary secondaryBtn mt-4" style="width:100px" />
                                </div>
                               </div>
                            </div>
                        </div>
                    </div>
                </div>
                <!-----End Table---->

            </div>
        </div>
    </div>
          </div> 
            <uc:MainFooter ID="MainFooter1" runat="server" />

    </form>
     </div>
     
 </body>
</html>