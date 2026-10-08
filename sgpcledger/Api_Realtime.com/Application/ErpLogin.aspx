<%@ page language="C#" autoeventwireup="true" enableeventvalidation="false" inherits="ErpLogin, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MainHeader.ascx" TagPrefix="uc" TagName="MainHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>


    <!DOCTYPE html
        PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
    <!DOCTYPE html>
    <html lang="en" id="main125" runat="server">

    <head runat="server">
        <meta http-equiv="PRAGMA" content="NO-CACHE" />
        <meta http-equiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title runat="server" id="d11">Attendance Management System | A Realtime Product</title>
        <link rel="stylesheet" media="screen" href="css/theme.new.css" />
        <link href="css/glightbox.css" rel="stylesheet" type="text/css" />
        <link rel="shortcut icon" href="images/favicon.ico" type="image/x-icon" />
        <link rel="apple-touch-icon" href="images/favicon.ico" />
        <link href="../css_new/bootstrap.min.css" rel="stylesheet" />
        <link href="../css_new/new-custom.css" rel="stylesheet" />
        <link href="../css_new/responsive.css" rel="stylesheet" />
        <style>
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

            .login-btn {
                margin: 0 auto;
                display: flex;
                width:100% !important;
              }
            .a.nav-link.active{
                background:var(--bs-primary) !important;
                background-color:var(--bs-primary) !important;
            }
        </style>

        <script type="text/javascript">
            function SetName() {
                var label = document.getElementById("<%=lblName.ClientID %>");

                //Set the value of Label.
                //label.innerHTML = "Mudassar Khan";
                const date1 = new Date();
                // alert(date1.toDateString());
                var todayString = date1.getFullYear() + "-" + date1.getUTCMonth + "-" + date1.getDate();
                label.innerHTML = date1.toDateString();
                //Set the value of Label in Hidden Field.
                document.getElementById("<%=hfName.ClientID %>").value = label.innerHTML;
            }
        </script>

        <script type="text/javascript">
            (function () {
                window.onload = function () {

                    //  const date1 = new Date();
                    //var todayString = date1.getFullYear() + "-" + date1.getMonth() + "-" + date1.getDate();
                    //if (typeof (document.getElementsByName('ClientDate').value) == "undefined")
                    //{
                    //    document.getElementsByName('ClientDate').value = todayString
                    //    document.getElementsByName('ClientDate1').value = todayString
                    //    document.getElementById('Label1').innerText = todayString


                    //    alert(todayString);
                    //}

                    // alert(document.getElementsByName('ClientDate1').value);

                    //alert(todayString);
                    var preloader = document.querySelector('.cs-page-loading');
                    preloader.classList.remove('active');
                    setTimeout(function () {
                        preloader.remove();
                    }, 2000);
                };
            })();
            function validateForm() {
                SetName();
                var x = document.forms["form1"]["TextBox1"].value;
                var y = document.forms["form1"]["TextBox2"].value;
                var z = document.forms["form1"]["TextBox3"].value;
                //if (x == null || x == "") {
                //    alert("Corporate Id is Not Empty");
                //    return false;
                //}
                if (y == null || y == "") {
                    alert("User Name is Not Empty");
                    return false;
                }
                if (z == null || z == "") {
                    alert("Password is Not Empty");
                    return false;
                }
            }
        </script>



         <script type="text/javascript">
             function restrictNumber(e) {
                 if ((event.keyCode > 64 && event.keyCode < 91) || (event.keyCode > 96 && event.keyCode < 123) || event.keyCode == 8)
                     return true;
                 else {
                     alert("Please enter character only");
                     return false;
                 }
             }
             function restrictAlphabets(e, zip) {
                 var x = e.which || e.keycode;
                 if ((x >= 48 && x <= 57) || x == 8 ||
                     (x >= 35 && x <= 40) || x == 46) {
                     document.getElementById("errorphone").style.display = "none";
                     return true;
                 }
                 else {
                     document.getElementById("errorphone").style.display = "block";
                     return false;
                 }
             }
         </script>

        <script type="text/javascript">
            function restrictAlphabets(e) {
                var x = e.which || e.keyCode;
                if (x >= 48 && x <= 57) return true;
                return false;
            }
            function rotate() {
                var df = document.getElementById('log');
                df.firstElementChild.firstElementChild.classList.remove('active');
                df.lastElementChild.firstElementChild.classList.add('active');
                var gh = document.getElementById('tblog');
                gh.firstElementChild.classList.remove('show');
                gh.firstElementChild.classList.remove('active');
                gh.lastElementChild.classList.add('active');
                gh.lastElementChild.classList.add('show');
                document.getElementById('TextBox1').value = document.getElementById('corp').value;
                document.getElementById('TextBox1').disabled = "true";
            }

            function rotate1() {
                alert('Multiple Corporate id register with this phone number please login with corporate id');
                var df = document.getElementById('log');
                df.firstElementChild.firstElementChild.classList.remove('active');
                df.lastElementChild.firstElementChild.classList.add('active');
                var gh = document.getElementById('tblog');
                gh.firstElementChild.classList.remove('show');
                gh.firstElementChild.classList.remove('active');
                gh.lastElementChild.classList.add('active');
                gh.lastElementChild.classList.add('show');
                document.getElementById('TextBox1').value = document.getElementById('corp').value;
            }
            
            function rotate2() {
                //for online realsoft -- data set corporate id
                var df = document.getElementById('log');
                df.firstElementChild.firstElementChild.classList.remove('active');
                df.lastElementChild.firstElementChild.classList.add('active');
                var gh = document.getElementById('tblog');
                gh.firstElementChild.classList.remove('show');
                gh.firstElementChild.classList.remove('active');
                gh.lastElementChild.classList.add('active');
                gh.lastElementChild.classList.add('show');
                if (document.getElementById('corp').value.length > 0) {
                    document.getElementById('TextBox1').value = document.getElementById('corp').value;
                }
                if (document.getElementById('TextBox1').value.length > 0) {
                    document.getElementById('corp').value = document.getElementById('TextBox1').value;
                }
            }

            function bl() {
                alert('Message : This Phone number not register with us');
                document.getElementById('TextBox1').value = "";
                document.getElementById('TextBox1').removeAttribute('disabled');

            }

        </script>

    </head>

    <body id="LoginForm">
         <uc:MainHeader ID="MainHeader2" runat="server" />
        <form id="form1" runat="server">
             
        <asp:ScriptManager ID="ScriptManager1" runat="server"></asp:ScriptManager>
            <div class="cs-page-loading active d-none">
                <div class="cs-page-loading-inner">
                    <div class="cs-page-spinner"></div>
                    <span>Loading...</span>
                </div>
                </div>
            <!-- Modal markup -->
<div class="modal" id="changeip" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Important Notice!</h5>
      </div>
      <div class="modal-body">
        <label class="fs-sm">
          Dear Customer,<br>
          If your biometric device is showing offline, please update the Server IP from <strong>92.204.144.234</strong> to <strong>72.167.133.224</strong> in your biometric device settings.<br><br>
          We apologize for the inconvenience.<br>
          Thank you for your cooperation.
        </label>
        <div class="modal-footer">
        
          <button type="button" class="close" data-dismiss="modal">Close</button>
        </div>
      </div>
    </div>
  </div>
</div>

            <main class="cs-page-wrapper d-flex flex-column">
                <section class="container-fluid login-container section-x-gutter section-y-gutter">
      <div class="row w-100 login-content align-items-center">
        <!-- Left Side Carousel -->
       <div class="col-lg-6 text-center">
           <img src="Image/Mian1.png" class="img-fluid rounded">
        </div>
        <!-- Right Side Login -->
        <div class="col-md-6 d-flex align-items-center justify-content-center mx-auto login-form">
          <div class="login-box w-100" style="max-width:500px;">

               <div class="cs-view show">
                                    
                                    <div class="bg-secondary rounded-lg pt-2 pb-1 px-3 signupBox">
                                         
                                   <%--    <a href="signup.aspx">  <p style="text-align:center; color:white; background:#FE4800; border-radius:8px; padding:2px; padding-top:10px; padding-bottom:10px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1); font-weight:bold; font-size:30px;">Login<span>   <asp:Label ID="Label1" runat="server" Text="" Visible="true" ></asp:Label>   <asp:Label ID="Label2" runat="server" Text="" Visible="true" />  </span></p>  </a>--%>
                             
                                        <ul class="nav nav-tabs" id="log" role="tablist">
                                            <li class="nav-item mr-1" id="ddd" runat="server">
                                                <a href="#email" id="A1" runat="server" class="nav-link active"
                                                    data-toggle="tab" role="tab">
                                                    <i class="fe-phone mr-2"></i>
                                                    <b>Mobile Number</b>
                                                </a>
                                            </li>
                                            <li class="nav-item">
                                                <a href="" class="nav-link" data-toggle="tab" role="tab">
                                                    <i class="fe-user mr-2"></i>
                                                    <b>Login with Corporate id</b>
                                                </a>
                                            </li>
                                        </ul>
                                        <div class="tab-content" id="tblog">
                                            <div class="tab-pane fade show active" id="email" role="tabpanel">
                                                <div class="form-group">
                                                    <label class="form-label"
                                                        for="recovery-email">Enter your registered phone number</label>
                                                    <asp:TextBox ID="txtphone" MaxLength="10" runat="server"
                                                        placeholder="Phone Number" autocomplete="off"
                                                        CssClass="form-control forget-input"
                                                       onkeypress='return restrictAlphabets(event)'></asp:TextBox>
                                                    <span id="errorphone" class="small text-danger font-weight-bold"
                                                        style="display: none">Only Numbers allowed</span>
                                                    <asp:UpdatePanel runat="server" UpdateMode="Conditional"
                                                        ViewStateMode="Enabled">
                                                        <ContentTemplate>
                                                            <asp:HiddenField runat="server" ID="corp" />
                                                            <asp:Button ID="Button2" runat="server"
                                                                CssClass="login-btn btn btn-primary my-4 px-5"
                                                                Text="Proceed"  OnClick="Button2_Click" />

                                                            <asp:Button ID="Button3" runat="server"
                                                                CssClass="login-btn btn btn-primary my-4 px-5 "
                                                                Text="Send Otp" OnClick="Button2_Click"  Style=" display:none;"/>
                                                        </ContentTemplate>
                                                    </asp:UpdatePanel>
                                                </div>
                                            </div>
                                            <div class="tab-pane fade" id="corporate" role="tabpanel">
                                                <div class="form-group">
                                                    <span class="text-dark font-weight-bold">Corporate ID<sup
                                                            class="text-danger ml-1">*</sup></span>
                                                    <span id="error" class="small text-danger font-weight-bold"
                                                        style="display: none">special characters not allowed</span>
                                                    <div class="input-group-overlay form-group">
                                                        <div class="input-group-prepend-overlay">
                                                            <span class="input-group-text"><i
                                                                    class="fe-briefcase"></i></span>
                                                        </div>
                                                       <asp:TextBox runat="server" placeholder="Corporate ID"
                                                            MaxLength="255" ID="TextBox1"
                                                            CssClass="form-control prepended-form-control" type="text"
                                                            onkeypress="return IsAlphaNumeric(event);"></asp:TextBox>                                                   
                                                    </div>
                                                    <asp:Panel ID="UpdatePanel1" runat="server"  Visible="false" >
                                                        <div class="row">
                                                            <div class="col-3 form-group">
                                                                <span
                                                                    class="text-dark d-block mt-2 font-weight-bold">Language</span>
                                                            </div>
                                                            <div class="col-md-9 form-group">
                                                                <asp:DropDownList ID="ddlLanguage" runat="server"
                                                                    class="form-control custom-select"
                                                                    OnSelectedIndexChanged="ddlLanguage_SelectedIndexChanged">
                                                                    <asp:ListItem Text="Select" Value="-1">
                                                                    </asp:ListItem>
                                                                    <asp:ListItem Text="English" Selected="True"
                                                                        Value="0"></asp:ListItem>
                                                                    <asp:ListItem Text="Spanish" Value="1">
                                                                    </asp:ListItem>
                                                                    <asp:ListItem Text="Arabic" Value="2">
                                                                    </asp:ListItem>
                                                                    <asp:ListItem Text="Persian" Value="3">
                                                                    </asp:ListItem>
                                                                    <asp:ListItem Text="Turkish" Value="4">
                                                                    </asp:ListItem>
                                                                    <asp:ListItem Text="Thai" Value="5"></asp:ListItem>
                                                                    <asp:ListItem Text="Chinese" Value="6">
                                                                    </asp:ListItem>
                                                                    <%--<asp:listitem text="vietnamese" value="7">
                                                                        </asp:listitem>--%>
                                                                        <asp:ListItem Text="Danish" Value="8">
                                                                        </asp:ListItem>
                                                                        <asp:ListItem Text="Swedish" Value="9">
                                                                        </asp:ListItem>
                                                                        <asp:ListItem Text="Norwegian" Value="10">
                                                                        </asp:ListItem>
                                                                        <asp:ListItem Text="Portuguese" Value="11">
                                                                        </asp:ListItem>
                                                                        <asp:ListItem Text="Macedonian" Value="12">
                                                                        </asp:ListItem>
                                                                </asp:DropDownList>
                                                                <div class="invalid-feedback">Please provide a valid
                                                                    city.</div>
                                                                <div class="valid-feedback">Looks good!</div>
                                                            </div>
                                                        </div>
                                                    </asp:Panel>
                                                    <span class="text-dark font-weight-bold">User Name<sup
                                                            class="text-danger ml-1">*</sup></span>
                                                    <div class="input-group-overlay form-group">
                                                        <div class="input-group-prepend-overlay">
                                                            <span class="input-group-text"><i
                                                                    class="fe-user"></i></span>
                                                        </div>
                                                        <asp:TextBox runat="server" MaxLength="255" ID="TextBox2"
                                                            CssClass="form-control prepended-form-control" type="text"
                                                            placeholder="Username"></asp:TextBox>
                                                    </div>
                                                    <span class="text-dark font-weight-bold">Password<sup
                                                            class="text-danger ml-1">*</sup></span>
                                                    <div class="input-group-overlay cs-password-toggle form-group">
                                                        <div class="input-group-prepend-overlay">
                                                            <span class="input-group-text"><i
                                                                    class="fe-lock"></i></span>
                                                        </div>
                                                        <asp:TextBox runat="server"
                                                            CssClass="form-control prepended-form-control"
                                                            OnTextChanged="TextBox3_TextChanged" type="password"
                                                            TextMode="Password" ID="TextBox3" placeholder="Password"
                                                            TabIndex="3"></asp:TextBox>
                                                      <%--  <label class="cs-password-toggle-btn">
                                                            <input class="custom-control-input" type="checkbox"  /><i
                                                                class="fe-eye cs-password-toggle-indicator"></i><span
                                                                class="sr-only">Show password</span>
                                                        </label>--%>
                                                        <br />
                                                          
                                                    </div>
                                                    <asp:Button ID="Button1" runat="server"
                                                        CssClass="login-btn btn btn-primary btn-block font-weight-bolder"
                                                        Text="Log in" OnClick="Button1_Click" 
                                                        OnClientClick="return validateForm()" TabIndex="4" />
                                                </div>
                                            </div>
                                        </div>

                                    </div>
                                    <div class="d-flex justify-content-between align-items-center form-group mt-2">
                                    <%--    <a class="nav-link-style font-size-md" href="forgetpasswd.aspx"><b>Forgot password?</b></a>--%>
                                        <p class="font-size-md mb-0">Don't have an account? <a href='CreateAccount.aspx' class='font-weight-bold'>Sign up</a></p>
                                    </div>
                                

                                </div>
                            </div>
          </div>
        </div>
   
    </section>

   
                <div class="container-fluid d-flex align-items-center d-none" style="flex: 1 0 auto;padding-top:8rem;">
                    <div class="w-100">
                        <div class="row">
                            
                            <div class="col-lg-5 col-md-5">
                                <div class="cs-view show">
                                    
                                 <%--   <div class="bg-secondary rounded-lg pt-2 pb-1 px-3 signupBox">
                                         
                                       <a href="signup.aspx">  <p style="text-align:center; color:white; background:#FE4800; border-radius:8px; padding:2px; padding-top:10px; padding-bottom:10px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1); font-weight:bold; font-size:14px;">Sign up  now and<span>(Get <asp:Label ID="lblfreeuser" runat="server" Text=""></asp:Label> Users for <asp:Label ID="lblmonths" runat="server" Text="" /> Months  ) for New Device only</span></p>  </a>
                                                        
                                       

                                    </div>--%>
                                    <div class="d-flex justify-content-between align-items-center form-group" style="margin:10px 5rem 0 10px;">
                                       <%-- <a class="nav-link-style font-size-ms" href="forgetpasswd.aspx"><b>Forgot password?</b></a>--%>
                                        <p class="font-size-ms mb-0">Don't have an account? <a href='CreateAccount.aspx' class='font-weight-bold'>Sign up</a></p>
                                    </div>
                                  <%--  <div class="mt-2 text-center">
                                        <img src="images/visit.png" style="width:50%" />
                                        <h2>Visitor Management System</h2>
                                        <h4>Get Free Demo : +91-88-6060-6565</h4>
                                    </div>--%>

                                   <%-- <h3 style="background: #766df4;color: #fff;border-radius: 4px;padding: 8px 0;text-align: center;">250 free users for 1st year</h3>--%>

                                </div>
                            </div>
                          <%--  <a href="https://realtimebiometrics.com/catetext.php">
                                <asp:Image ImageUrl="~/images/product.gif" ID="ImageButton1" runat="server"
                                    Style="position: absolute; right: 61px; height: 69%; border-radius: 20px">
                                </asp:Image>
                            </a>--%>

                        </div>
                    </div>
                </div>
                <%--<iframe src="https://realtimebiometrics.com/chat/" temp_src="https://realtimebiometrics.com/chat/"
                    style="width: 715px;height:600px;border:0" scrolling="no"></iframe>--%>
            </main>
            
              <input id="ClientDate" type="hidden"  name="ClientDate" runat="server" />
            <asp:HiddenField ID="ClientDate1" runat="server"  ViewStateMode="Enabled" />
             
            
            

 
             <asp:Label ID = "lblName"    runat="server" ForeColor="White" />
             <asp:HiddenField ID = "hfName" runat = "server" />
            <script type="text/javascript" src="js/jquery.new.js"></script>
            <script type="text/javascript" src="js/bootstrap.new.js"></script>
            <script type="text/javascript" src="js/theme.new.js"></script>
            <script type="text/javascript" src="js/glightbox.js"></script>
        <%--    <script type="text/javascript" src="https://cdnjs.cloudflare.com/ajax/libs/OwlCarousel2/2.3.4/owl.carousel.min.js"></script>--%>
            <script type="text/javascript">
                $('.owl-carousel').owlCarousel({
                    autoplay:true,
                    loop:true,
                    margin: 10,
                    nav: false,
                    responsive:{
                        0:{
                            items:1
                        },
                        600:{
                            items:1
                        },
                        1000:{
                            items:1
                        }
                    }
                })
            </script>
            <script type="text/javascript">
                const lightbox = GLightbox({
                    plyr: {
                        config: {
                            ratio: '16:9', // or '4:3'
                            muted: false,
                            hideControls: false,
                            youtube: {
                                noCookie: true,
                                rel: 0,
                                showinfo: 0,
                                iv_load_policy: 3
                            }
                        }
                    }
                });
            </script>
  

         <%--   <script type="text/javascript">
                $(document).ready(function () {
                    $("form").bind("keypress", function (e) {
                        if (e.keyCode == 13) {
                            return false;
                        }
                    });
                    $('#changeip').modal('show');
                });
            </script>--%>

        

        </form>
           <uc:MainFooter ID="MainFooter1" runat="server" />
    </body>

    </html>