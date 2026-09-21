<%@ page language="C#" autoeventwireup="true" inherits="CreateAccount, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MainHeader.ascx" TagPrefix="uc" TagName="MainHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Join Us</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap" rel="stylesheet" />
    <link href="../css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="../css_new/new-custom.css" rel="stylesheet" />
    <link href="../css_new/responsive.css" rel="stylesheet" />

    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css"/>   
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet"/>    
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css" integrity="sha512-yz5fyvT..." crossorigin="anonymous" referrerpolicy="no-referrer" /> 
    <link href="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css" rel="stylesheet" />
   

        <style type="text/css">

            body{
                margin:0 !important;
                margin-top:100px !important;
            }

            .bg-secondary.signupBox {
            --bs-bg-opacity: 1;
            background-color: #fff !important;
            padding: 2rem 1.5rem !important;
          }

              .signupBox a {
                     text-decoration: none;
              }

            .signupBox a p {
            font-size: 15px !important;
            font-weight: 600 !important;
            color: #000 !important;
            background: #fff !important;
            box-shadow: none !important;
             text-decoration: none;
             margin-bottom:10px;
        }

              .signupBox ul {
                  border:none !important;
              }

            .signupBox ul li a {
                border: 1px solid #eee !important;
                margin-bottom: 20px !important;
                margin-right:15px !important;
                border-radius:10px !important;
                font-size:14px !important;
            }

             .signupBox ul li .nav-link.active{
                 background-color:var(--bs-primary) !important;
                 color:#fff !important;
            }

            .signupBox ul li a b{
                font-weight:500 !important;
            }

            .form-group span, label {
            font-size: 14px !important;
            margin-bottom: 5px !important;
            display: inline-block !important;
            color: #4c5258 !important;
            font-weight: 500 !important;
            padding-left:0 !important;
        }

            span#errorphone {
                margin-top: 5px;
            }

            .input-group-overlay .prepended-form-control:not(.rounded-left-0) {
                padding-left: 12px !important;
            }


            .input-group-append-overlay, .input-group-prepend-overlay {
                display:none !important;
            }

            .login-btn, #BtnLogin{
                margin: 0 auto;
                display: flex;
                width:100% !important;
              }
            .a.nav-link.active{
                background:var(--bs-primary) !important;
                background-color:var(--bs-primary) !important;
            }
       
        .cs-page-loading {
            position: fixed;
            top: 0;
            right: 0;
            bottom: 0;
            left: 0;
            width: 100%;
            height: 100%;
            -webkit-transition: all .4s .2s ease-in-out;
            transition: all .4s .2s ease-in-out;
            background-color: #fff;
            opacity: 0;
            visibility: hidden;
            z-index: 9999;
        }

            .cs-page-loading.active {
                opacity: 1;
                visibility: visible;
            }

        .cs-page-loading-inner {
            position: absolute;
            top: 50%;
            left: 0;
            width: 100%;
            text-align: center;
            -webkit-transform: translateY(-50%);
            transform: translateY(-50%);
            -webkit-transition: opacity .2s ease-in-out;
            transition: opacity .2s ease-in-out;
            opacity: 0;
        }

        .cs-page-loading.active > .cs-page-loading-inner {
            opacity: 1;
        }

        .cs-page-loading-inner > span {
            display: block;
            font-family: 'Open Sans', sans-serif;
            font-size: 1rem;
            font-weight: normal;
            color: #918773;
        }

        .cs-page-spinner {
            display: inline-block;
            width: 2.75rem;
            height: 2.75rem;
            margin-bottom: .75rem;
            vertical-align: text-bottom;
            border: .15em solid #f18b38;
            border-right-color: transparent;
            border-radius: 50%;
            -webkit-animation: spinner .75s linear infinite;
            animation: spinner .75s linear infinite;
        }
         header{
                position:fixed!important;
                background:#fff;
                box-shadow:0px 17px 10px -10px rgba(0, 0, 0, 0.4);
            }

      .navbar-brand {
    display: inline-block;
    padding-top: 0;
    padding-bottom: 0;
    margin-right: 15px;
    font-size: 1.625rem;
    line-height: inherit;
    white-space: nowrap
    }

        @-webkit-keyframes spinner {
            100% {
                -webkit-transform: rotate(360deg);
                transform: rotate(360deg);
            }
        }

        @keyframes spinner {
            100% {
                -webkit-transform: rotate(360deg);
                transform: rotate(360deg);
            }
        }
    </style>

     <script type="text/javascript">
    $(document).ready(function () {
        $("#DropDownList1").msDropDown();
    });
    var yourDate = new Date();
    alert(formatDate(yourDate));

</script>

    <script type="text/javascript">
        function formatDate(date)
        {
    var d = new Date(date),
        month = '' + (d.getMonth() + 1),
        day = '' + d.getDate(),
        year = d.getFullYear();

    if (month.length < 2) 
        month = '0' + month;
    if (day.length < 2) 
        day = '0' + day;

    return [year, month, day].join('-');
    }

    </script>
    <script type="text/javascript">
        (function ()
        {
            window.onload = function ()
            {
                var preloader = document.querySelector('.cs-page-loading');
                preloader.classList.remove('active');
                setTimeout(function () {
                    preloader.remove();
                }, 2000);
            };
        })();
    </script>
    <script language="javascript" type="text/javascript">
        function ValidateAlpha(evt)
        {
            var keyCode = (evt.which) ? evt.which : evt.keyCode
            if ((keyCode < 65 || keyCode > 90) && (keyCode < 97 || keyCode > 123) && keyCode != 32) {
                return false;
            }
            else if (keyCode == 32)
            {
                return false;
            }
            return true;
        }
    </script>
    <script type="text/javascript">
        function validateForm()
        {
            alert('Helo');
            var a = document.forms["form1"]["txtcompanyname"].value;
            var b = document.forms["form1"]["txtcompanyaddress"].value;
            var c = document.forms["form1"]["txtemail"].value;
            var x = document.forms["form1"]["txtphone"].value;
            var y = document.forms["form1"]["LoginName"].value;
            var d = document.forms["form1"]["txtuid"].value;
            var e = document.forms["form1"]["txtpwd"].value;
            var f = document.forms["form1"]["txt_confirm_pass"].value;
            if (a == null || a == "")
            {
                alert("Company Name is Not Empty");
                txtcompanyname.Focus();
                return;
            }
            if (b == null || b == "")
            {
                alert("Company Address is Not Empty");
                txtcompanyname.Focus();
                return;
            }
            if (c == null || c == "")
            {
                alert("Email is Not Empty");
                txtcompanyname.Focus();
                return;
            }
            if ((x.length < 8) || (x.length > 14))
            {
                alert(" Your Mobile Number must be 8 to 12 Integers Allowed and charecter is not allowed");
                return false;
            }
            if (isNaN(x)) {
                alert("Enter the valid Mobile Number(Like : 9566137117)");
                document.form1.txtphone.focus();
                return false;
            }
            if (y == null || y == "")
            {
                alert("Corporate Id is Not Empty");
                return false;
            }
            if ((y.length < 2) || (y.length > 50))
            {
                alert("Your Character must be 3 to 50 Character");
                return false;
            }
            re = /^\w+$/;
            if (!re.test(form1.LoginName.value))
            {
                alert("Error: Corporate Id must contain only letters, numbers and underscores!");
                return false;
            }

            if (d == null || d == "")
            {
                alert("User Name is Not Empty");
                txtcompanyname.Focus();
                return;
            }
            if (e == null || e == "")
            {
                alert("Password is Not Empty");
                txtcompanyname.Focus();
                return;
            }
            if (f == null || f == "")
            {
                alert("Confirm Password is Not Empty");
                txtcompanyname.Focus();
                return;
            }
        }
    </script>
    <script type="text/javascript">
        function restrictAlphabets(e, zip)
        {
            var x = e.which || e.keycode;
            if ((x >= 48 && x <= 57) || x == 8 ||
                (x >= 35 && x <= 40) || x == 46)
                return true;
            else {
                alert("Only Number allowed");
                return false;
            }
        }
        function otpv()
        {
            if (document.getElementById('txtemail').value == "")
            {
                alert('Please Enter Your Email Address');
            }
            else if (document.getElementById('txtphone').value == "")
            {
                alert('Please Enter Your Mobile Number');
            }
            else {
                var rt = document.getElementById('txtphone').value.length;
                    if (rt >= 10)
                     {
                         //document.getElementById('Button2').click();
                         otpver();

                     }
                    else
                     {
                        alert('Please Enter correct Mobile Number');
                     }
                 }
        }

        function num()
        {
        //Regex for Valid Characters i.e. Alphabets, Numbers and Space.
        var regex = /^[A-Za-z0-9 ]+$/

        //Validate TextBox value against the Regex.
        var isValid = regex.test(document.getElementById("LoginName").value);
            if (!isValid)
            {
            alert("Contains Special Characters.");
           // return;
            } else
            {
           // alert("Does not contain Special Characters.");
            return;
            }
        }
    </script>
     <script type="text/javascript">
        var specialKeys = new Array();
        specialKeys.push(8); //Backspace
        specialKeys.push(9); //Tab
        specialKeys.push(46); //Delete
        specialKeys.push(36); //Home
        specialKeys.push(35); //End
        specialKeys.push(37); //Left
        specialKeys.push(39); //Right
         function IsAlphaNumeric(e) {
                 if ((e.keyCode >= 48 && e.keyCode <= 57) || (specialKeys.includes(e.keyCode) == true)) {
                     document.getElementById("error").style.display = "inline";
                     return false;
                 } else {
                    var e = e || window.event;
                    var k = e.which || e.keyCode;
                    var s = String.fromCharCode(k);
                    return !/^[\\\"\'\;,\:<\>\|~`!@#\$%^&*\(\)]$/i.test(s);
                     //var keyCode = e.keyCode == 0 ? e.charCode : e.keyCode;
                     //var ret = ((keyCode >= 48 && keyCode <= 57) || (keyCode >= 65 && keyCode <= 90) || (keyCode >= 97 && keyCode <= 122) || (specialKeys.indexOf(e.keyCode) != -1 && e.charCode != e.keyCode));
                     //document.getElementById("error").style.display = ret ? "none" : "inline";
                 }
         }
    </script>
</head>
<body>
       <main class="main-container">            
       <uc:MainHeader ID="MainHeader2" runat="server" />          
           <form runat="server" id="form1" >
                <asp:ScriptManager ID="ScriptManager1" runat="server"></asp:ScriptManager>
                 <div class="container-fluid d-flex justify-content-center pt-4 pt-md-6">
                     <div class="row w-100 login-content align-items-center">
                    <!-- Left Side Carousel -->
                   <div class="col-lg-6 text-center">
                       <img src="Image/Mian1.png" class="img-fluid rounded">
                    </div>
                     <div class="col-md-6 d-flex align-items-center justify-content-center mx-auto signup-form">
                      <div class="col-md-12  px-4 py-1 p-sm-4 rounded-lg">
                             
                             <h3 class="h3" style="text-align:center">Sign up <span></span></h3>                       
                          <div class="row">
                      
                              <div class="col-sm-6 form-group">
                                  <label class="form-label font-weight-bold">Company Name<sup class="text-danger ml-1">*</sup></label>
                                  <asp:TextBox runat="server"   autocomplete="off" MaxLength="255" ID="txtcompanyname" placeholder="Company Name" cssClass="form-control required "  type="text"></asp:TextBox>
                              </div>
                              <div class="col-sm-6 form-group">
                                  <label class="form-label font-weight-bold">Contact Person<sup class="text-danger ml-1">*</sup></label>
                                  <asp:TextBox runat="server" autocomplete="off" MaxLength="255" ID="txtcompanyaddress" placeholder="Contact Person" cssClass="form-control required" type="text"></asp:TextBox>
                              </div>
                              <div class="col-sm-6 form-group mb-0">
                                  <label class="form-label font-weight-bold">Email address<sup class="text-danger ml-1">*</sup></label>
                                  <asp:TextBox runat="server" autocomplete="off" MaxLength="255" placeholder="Email Address" ID="txtemail" class="form-control required" type="text"></asp:TextBox>
                              </div>

                                <div class="col-sm-6 form-group mb-0">
                                  <label class="form-label font-weight-bold">Country Code<sup class="text-danger ml-1">*</sup></label>
                                    <asp:DropDownList ID="DropDownList1"  class="form-control" runat="server"  ></asp:DropDownList>
                              </div>

                               <div class="col-sm-6 form-group mb-0">
                                  <label class="form-label font-weight-bold">Pin Code<sup class="text-danger ml-1">*</sup></label>
                                     <asp:TextBox runat="server" autocomplete="off" MaxLength="6" ID="txtPin" placeholder="Pin Code" onkeypress='return restrictAlphabets(event)' cssClass="form-control required" type="text"></asp:TextBox>

                                   </div>

                              <div class="col-sm-6 form-group mb-0">
                                  <div class="row">
                                      <div class="col form-group">
                                          <label class="form-label font-weight-bold d-block" id="lblphones" runat="server">Phone number<sup class="text-danger ml-1">*</sup></label>
                                  
                                   <asp:TextBox runat="server" Width="300px" autocomplete="off" MaxLength="10" CssClass="form-control d-inline required" placeholder="Phone Number" ID="txtphone" type="text" onkeypress='return restrictAlphabets(event)'> </asp:TextBox>
                                        <asp:UpdatePanel ID="UpdatePanel2" runat="server" class="d-inline" UpdateMode="Conditional" ViewStateMode="Enabled">
                                            <ContentTemplate>
                                                <asp:Button ID="Button2" runat="server" Text="Send OTP" onclick="Button2_Click" CssClass="btn btn-primary mt-n1 d-inline"   />
                                            </ContentTemplate>
                                        </asp:UpdatePanel>
                                      </div>
                                  </div>
                              </div>                           

                              <div class="col-sm-6 form-group">
                                  <label class="form-label font-weight-bold">Corporate ID<sup class="text-danger ml-1" id="lblCorporateID" runat="server"  >*</sup></label>
                                   <span id="error" style="color: Red; display: none">* Special Characters not allowed</span>
                                  <asp:TextBox ID="LoginName" autocomplete="off" runat="server" placeholder="Corporate ID" MaxLength="255" class="input" type="text" onkeypress="return IsAlphaNumeric(event);" ondrop="return false;" onpaste="return false;" Enabled="false" CssClass="form-control" pattern="[A-Za-z0-9]+" onkeydown="if(['Space'].includes(arguments[0].code)){return false;}" ></asp:TextBox>
                              </div>
                              <div class="col-sm-6 form-group">
                                  <label class="form-label font-weight-bold" id="lblUserName" runat="server" >User Name<sup class="text-danger ml-1">*</sup></label>
                                  <asp:TextBox ID="txtuid" autocomplete="off" runat="server" MaxLength="255" placeholder="UserName" class="input" type="text"  Enabled="false"  CssClass="form-control"  ></asp:TextBox>
                              </div>
                              <div class="col-sm-6 form-group">
                                  <label class="form-label font-weight-bold" id="lblPassword" runat="server" >Password<sup class="text-danger ml-1">*</sup></label>
                                 
                                  <asp:TextBox runat="server" autocomplete="off" placeholder="Password" MaxLength="255" ID="txtpwd" class="input" TextMode="Password" Enabled="false"  CssClass="form-control" ></asp:TextBox>
                              </div>
                              <div class="col-sm-6 form-group">
                                  <label class="form-label font-weight-bold" id="lblConfirmpassword" runat="server" >Confirm password<sup class="text-danger ml-1">*</sup></label>
                                  <asp:TextBox runat="server" autocomplete="off" MaxLength="255" ID="txt_confirm_pass" class="input" placeholder="Confirm Passwrd" TextMode="Password" Enabled="false"  CssClass="form-control" ></asp:TextBox>
                              </div>
                              <div class="col-sm-12" id="dddd" runat="server">
                               <asp:UpdatePanel ID="UpdatePanel3" class="row mx-0" runat="server" UpdateMode="Conditional" ViewStateMode="Enabled">
                                 <ContentTemplate>
                              <div class="col-sm-6 form-group p-0 d-none ">
                                  <label class="form-label font-weight-bold" id="lbl1" runat="server">Partner ID</label>
                                  <asp:TextBox runat="server" autocomplete="off" MaxLength="255" ID="txtPartnerid" CssClass="form-control" placeholder="Partner ID" AutoPostBack="True" OnTextChanged="txtPartnerid_TextChanged" ></asp:TextBox>
                              </div>
                              <div class="col-sm-6 form-group d-none ">
                                  <label class="form-label font-weight-bold" id="lbl2" runat="server" >Dealer Name</label>
                                  <asp:TextBox runat="server" autocomplete="off" MaxLength="255" ID="Cname" class="input" placeholder="Dealer Name" CssClass="form-control" Enabled="false"></asp:TextBox>
                              </div>
                                                </ContentTemplate>
                                  </asp:UpdatePanel>
                                  </div>
                                 <%-- </asp:Panel>--%>
                                     <%--  </ContentTemplate>
                                  </asp:UpdatePanel>--%>

                          </div>
                          <div class="col-sm-12 text-center pt-2">
                              <asp:UpdatePanel ID="UpdatePanel4" class="row text-center mx-0" runat="server" UpdateMode="Conditional" ViewStateMode="Enabled">
                                  <ContentTemplate>
                                      <asp:Button id="BtnLogin" runat="server" onclick="BtnLogin_Click" onclientclick="return validateForm()" Enabled="false" cssclass="btn btn-primary px-7 m-auto login-btn" Text="Sign Up"  />
                                   </ContentTemplate>
                              </asp:UpdatePanel>
                          </div>
                      </div>
                  </div>
                 </div>
                 </div>

      <section class="container-fluid login-container section-x-gutter section-y-gutter">          
       <div class="row w-100 login-content align-items-center">     
        <div class="modal fade" id="loadsing" tabindex="-1" role="dialog"> 
            <div class="modal-dialog modal-dialog-centered" role="document" style="max-width:350px;">
                <div class="modal-content">
                    <div class="modal-body">
                        <div class="align-middle">
                            </div>
                    </div>
                </div>
            </div>
            </div> 

         <div class="modal fade" id="signu" tabindex="-1" role="dialog">
            <div class="modal-dialog modal-dialog-centered" role="document">
                <div class="modal-content">
                    <div class="modal-body">
                        <div class="text-center pb-3">
                        <asp:Image ID="gifsuc" CssClass="img-fluid d-block m-auto" runat="server" ImageUrl="~/images/complete.gif" />
                            <asp:Label ID="conmsg" runat="server" Text="Account Created Successfully" CssClass="h4 text-success d-block"></asp:Label>
                            <asp:LinkButton ID="logbtn" runat="server" Text="Login Now" CssClass="btn btn-primary btn-lift mt-2" PostBackUrl="~/Default.aspx" />
                        </div>
                    </div>
                </div>
             </div>
          </div>

       <div class="modal fade" id="otpverify" tabindex="-1" role="dialog">
         <asp:UpdatePanel ID="UpdatePanel1" runat="server" UpdateMode="Conditional" ViewStateMode="Enabled">
             <ContentTemplate>
            <div class="modal-dialog modal-dialog-centered" role="document" style="height:90vh;">
              <div class="modal-content">
                <div class="modal-body">
                  <h4 class="modal-title">We have sent you an otp to your email</h4>
                  <p class="fs-sm"><asp:Label ID="and" runat="server" Text="and " Visible="false"></asp:Label>  <span class="h4"><asp:Label ID="phlabl" runat="server" Text="On Whatsapp phone number" Visible="false"></asp:Label> </span></p>
                    <div class="row">
                        <div class="col-10">
                            <label class="form-label font-weight-bold">Enter your OTP </label><asp:Label ID="invotp" runat="server" Text="" CssClass="small text-danger"></asp:Label>
                            <asp:TextBox ID="TextBox1" autocomplete="off" placeholder="******" CssClass="form-control" runat="server" MaxLength="6"></asp:TextBox>
                        </div>
                        <div class="col-2 text-center">
                            <asp:Button ID="Button1" CssClass="btn btn-primary text-white font-weight-bold" style="margin-top:30px" runat="server" Text="Resend" OnClick="Button1_Click" Visible="false" />
                        </div>
                       </div>
                    <small class="h6 text-muted">Your OTP will be valid for 5 mins only.</small>
                </div>
                <div class="modal-footer">

                    <asp:Button ID="verify" CssClass="btn btn-primary btn-shadow btn-sm" runat="server" Text="Verify" OnClick="verify_Click" />
                    <asp:Button ID="Btncloseverify" CssClass="btn btn-primary btn-shadow btn-sm" runat="server" OnClientClick="closeverify();" Text="Close"   />

                  <%--<button class="btn btn-secondary btn-sm" type="button" data-dismiss="modal">Close</button>--%>
                </div>
              </div>

                                                  </ContentTemplate>
                                                </asp:UpdatePanel>
            </div>
         
        <div class="cs-page-loading active">
            <div class="cs-page-loading-inner">
                <div class="cs-page-spinner"></div>
                <span>Loading...</span>
            </div>
           </div>        
        
      </div>
    </section>                    
     
    </form>
         <uc:MainFooter ID="MainFooter1" runat="server" />
   </main>

    <script type="text/javascript" src="js/jquery.new.js"></script>
    <script type="text/javascript" src="js/bootstrap.new.js"></script>
    <script type="text/javascript" src="js/theme.new.js"></script>
    <script type="text/javascript">
        function otpver()
        {
            //alert('hello');
            
           // $('#loadsing').modal('hide');

             $('#otpverify').modal('show');

            //$('#otpverify').modal({
            //    backdrop: 'static',
            //    keyboard: false
            //});
        }
        function versign()
        {
            $('#loadsing').modal('hide');
            $('#signu').modal({
                backdrop: 'static',
                keyboard: false
            });
        }
        function sig()
        {
           $('#loadsing').modal('toggle');
   
        }

        function closeverify()
        {
            $('#otpverify').modal('toggle');
               $('#loadsing').modal('toggle');
         //   $('#loadsing').modal('hide');
        }

        function helo()
        {
            document.getElementById('txtcompanyname').disabled='true';
            document.getElementById('txtcompanyaddress').disabled = 'true';
            document.getElementById('txtemail').disabled = 'true';
            document.getElementById('txtphone').disabled = 'true';
            document.getElementById('DropDownList1').disabled = 'true';
            document.getElementById('txtPin').disabled = 'true';
            document.getElementById('Button2').disabled = 'true';

            document.getElementById('LoginName').removeAttribute('disabled');
            document.getElementById('txtuid').removeAttribute('disabled');
            document.getElementById('txtpwd').removeAttribute('disabled');
            document.getElementById('txt_confirm_pass').removeAttribute('disabled');
              try
              {
                    if (document.getElementById('txtPartnerid') === null)
                    {
                        console.log('Working...');
                    }
                    else
                    {
                        document.getElementById('txtPartnerid').removeAttribute('disabled');
                    }
              }
              catch (err)
              {
                console.log(err);
              }
            document.getElementById('BtnLogin').removeAttribute('disabled');
            $('#otpverify').modal('hide');
            $('#loadsing').modal('hide');
          }
        function otpverhide()
        {
            $('#otpverify').hide();
        }
        function vrt()
        {
            document.getElementById('serr').innerText = "Sending...";
        }
        $('#Button2').on('click', function ()
        {
            var $this = $(this);
            $this.button('loading');
            setTimeout(function ()
            {
                $this.button('reset');
            }, 8000);
        });         
    </script>   
</body>
</html>