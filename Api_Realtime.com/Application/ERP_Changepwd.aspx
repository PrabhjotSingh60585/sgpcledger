<%@ page language="C#" autoeventwireup="true" inherits="ERP_Changepwd, App_Web_hkoqzaxf" %>
<%@ Register Src="~/UserControl/MenuHeader.ascx" TagPrefix="uc" TagName="MenuHeader" %>
<%@ Register Src="~/UserControl/MainFooter.ascx" TagPrefix="uc" TagName="MainFooter" %>

<!DOCTYPE html>
<html lang="en">
<head runat="server">
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Change Password</title>
 
     <link href="css_new/bootstrap.min.css" rel="stylesheet" />
    <link href="css_new/new-custom.css" rel="stylesheet" />
    <link href="css_new/responsive.css" rel="stylesheet" />  
    <link href="css_new/bootstrap-icons.min.css" rel="stylesheet" />
  
     <style>
        body {
            background: linear-gradient(180deg, #f6f8fb 0%, #eef1f6 100%);
            font-family: "Segoe UI", Roboto, Arial, sans-serif;
            color: #333;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
        }

        /* Center the main content vertically */
        .main-panel {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 0;
        }

        .password-card {
            width: 100%;
            max-width: 720px;
            border-radius: 12px;
            background: #fff;
            margin-top:100px;
            box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
            border: none;
        }

        .password-card .card-header {
            background: linear-gradient(90deg, #F57C00, #F2994A);
            color: #fff;
            font-weight: 600;
            font-size: 1.25rem;
            padding: 1rem 1.5rem;
            border-radius: 12px 12px 0 0;
            text-align: center;
        }

        .password-card .card-body {
            padding: 2rem;
        }

        .form-label {
            font-weight: 600;
        }

        .form-control {
            border-radius: 8px;
            padding: 0.6rem 1rem;
        }

        .form-control:focus {
            border-color: #F57C00;
            box-shadow: 0 0 0 0.15rem rgba(245, 124, 0, 0.2);
        }

        .input-with-icon {
            position: relative;
        }

        .toggle-password {
            position: absolute;
            top: 50%;
            right: 12px;
            transform: translateY(-50%);
            cursor: pointer;
            color: #888;
            transition: color 0.2s ease;
        }

        .toggle-password:hover {
            color: #F57C00;
        }

        .btn-primary-custom {
            background: linear-gradient(90deg, #F57C00, #F2994A);
            border: none;
            color: #fff;
            border-radius: 10px;
            padding: 0.6rem 1.2rem;
            font-weight: 600;
        }

        .btn-primary-custom:hover {
            opacity: 0.9;
        }

        .btn-outline-custom {
            color: #F57C00;
            border: 2px solid #F57C00;
            border-radius: 10px;
            padding: 0.6rem 1.2rem;
            font-weight: 600;
            background: transparent;
        }

        .btn-outline-custom:hover {
            background: rgba(245, 124, 0, 0.07);
        }

        /* Reduce gap between header and form */
        .right-content {
            padding-top: 0 !important;
            margin-top: 0 !important;
        }

        /* Responsive */
        @media (max-width: 576px) {
            .password-card {
                margin: 1rem;
            }
        }
    </style>
</head>
<body>
    <div class="right-content">
    <form id="form1" runat="server">
        <!-- Top Menu -->
        <uc:MenuHeader ID="MainHeader" runat="server" />
        <!-- Page Content -->
        <div class="main-panel">
            <div class="content">
                <div class="container-fluid">              
                    <div class="card password-card" id="changepassword" runat="server" visible="true">
                        <!-- Header -->
                        <div class="card-header">
                            <i class="bi bi-lock-fill" style="font-size:1.25rem"></i>
                            <span style="margin-left:.45rem;">Change Password</span>
                        </div>

                        <!-- Body -->
                        <div class="card-body">
                            <div class="row g-3">
                                <!-- Old Password -->
                                <div class="col-md-6 col-12">
                                    <label for="<%= txtOld.ClientID %>" class="form-label">Old Password <span class="text-danger">*</span></label>
                                    <div class="input-with-icon">
                                        <asp:TextBox ID="txtOld" runat="server" CssClass="form-control" MaxLength="50" TextMode="Password" autocomplete="off"></asp:TextBox>
                                        <i class="bi bi-eye toggle-password" onclick="togglePassword('<%= txtOld.ClientID %>', this)" title="Show / hide"></i>
                                    </div>
                                    <span id="errOld" class="small text-danger" style="display:none"></span>
                                </div>

                                <!-- New Password -->
                                <div class="col-md-6 col-12">
                                    <label for="<%= txtNew.ClientID %>" class="form-label">New Password <span class="text-danger">*</span></label>
                                    <div class="input-with-icon">
                                        <asp:TextBox ID="txtNew" runat="server" CssClass="form-control" MaxLength="50" TextMode="Password" autocomplete="off"></asp:TextBox>
                                        <i class="bi bi-eye toggle-password" onclick="togglePassword('<%= txtNew.ClientID %>', this)" title="Show / hide"></i>
                                    </div>
                                    <span id="errNew" class="small text-danger" style="display:none"></span>
                                    <div class="small-hint mt-1">Use at least 6 characters. Avoid common words.</div>
                                </div>

                                <!-- Buttons -->
                                <div class="col-12 d-flex justify-content-end gap-2 mt-2">
                                    <asp:LinkButton ID="cmdsave" runat="server"
                                        CssClass="btn btn-primary-custom"
                                        ToolTip="Change Password"
                                        OnClientClick="return validatePasswords();"
                                        OnClick="cmdsave_Click">
                                        <i class="bi bi-key me-1"></i> Reset
                                    </asp:LinkButton>

                                    <button id="cmdcancel" runat="server" onserverclick="cmdcancel_Click"
                                        type="button"
                                        class="btn btn-outline-custom"
                                        title="Close Change Password">
                                        <i class="bi bi-x-circle me-1"></i> Cancel
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div> <!-- /card -->
                </div>
            </div>
        </div>

        <!-- Footer -->
        <uc:MainFooter ID="MainFooter1" runat="server" />

        <!-- Scripts: keep them at bottom -->
        <script type="text/javascript">
            // Get client IDs once (safe)
            var txtOldClient = '<%= txtOld.ClientID %>';
            var txtNewClient = '<%= txtNew.ClientID %>';

            function validatePasswords() {
                var txtOld = document.getElementById(txtOldClient);
                var txtNew = document.getElementById(txtNewClient);
                var errOld = document.getElementById('errOld');
                var errNew = document.getElementById('errNew');

                // Reset visuals
                if (errOld) { errOld.style.display = 'none'; errOld.innerText = ''; }
                if (errNew) { errNew.style.display = 'none'; errNew.innerText = ''; }
                if (txtOld && txtOld.classList) txtOld.classList.remove('is-invalid');
                if (txtNew && txtNew.classList) txtNew.classList.remove('is-invalid');

                var oldVal = (txtOld && txtOld.value || '').trim();
                var newVal = (txtNew && txtNew.value || '').trim();
                var minLen = 6; // slightly increased for UX
                var valid = true;

                // Forbidden characters
                var forbidden = ['=', '<', '>', '/'];
                function hasForbidden(s) {
                    for (var i = 0; i < forbidden.length; i++) {
                        if (s.indexOf(forbidden[i]) !== -1) return true;
                    }
                    return false;
                }

                if (oldVal === '') {
                    if (errOld) { errOld.innerText = 'Please enter old password.'; errOld.style.display = 'block'; }
                    if (txtOld && txtOld.classList) txtOld.classList.add('is-invalid');
                    valid = false;
                } else if (hasForbidden(oldVal)) {
                    if (errOld) { errOld.innerText = 'Old password contains invalid characters.'; errOld.style.display = 'block'; }
                    if (txtOld && txtOld.classList) txtOld.classList.add('is-invalid');
                    valid = false;
                }

                if (newVal === '') {
                    if (errNew) { errNew.innerText = 'Please enter new password.'; errNew.style.display = 'block'; }
                    if (txtNew && txtNew.classList) txtNew.classList.add('is-invalid');
                    valid = false;
                } else if (hasForbidden(newVal)) {
                    if (errNew) { errNew.innerText = 'New password contains invalid characters.'; errNew.style.display = 'block'; }
                    if (txtNew && txtNew.classList) txtNew.classList.add('is-invalid');
                    valid = false;
                } else if (newVal.length < minLen) {
                    if (errNew) { errNew.innerText = 'New password must be at least ' + minLen + ' characters.'; errNew.style.display = 'block'; }
                    if (txtNew && txtNew.classList) txtNew.classList.add('is-invalid');
                    valid = false;
                } else if (newVal === oldVal) {
                    if (errNew) { errNew.innerText = 'New password must be different from old password.'; errNew.style.display = 'block'; }
                    if (txtNew && txtNew.classList) txtNew.classList.add('is-invalid');
                    valid = false;
                }

                return valid;
            }

            // Toggle password visibility — expects actual client ID
            function togglePassword(clientId, iconEl) {
                var txt = document.getElementById(clientId);
                if (!txt) return;
                if (txt.type === "password") {
                    txt.type = "text";
                    iconEl.classList.remove('bi-eye');
                    iconEl.classList.add('bi-eye-slash');
                } else {
                    txt.type = "password";
                    iconEl.classList.remove('bi-eye-slash');
                    iconEl.classList.add('bi-eye');
                }
            }

            // Optional: submit on Enter with validation
            (function () {
                var oldEl = document.getElementById(txtOldClient);
                var newEl = document.getElementById(txtNewClient);
                function onKey(e) {
                    if (e.key === 'Enter') {
                        if (!validatePasswords()) e.preventDefault();
                    }
                }
                if (oldEl) oldEl.addEventListener('keydown', onKey);
                if (newEl) newEl.addEventListener('keydown', onKey);
            })();
        </script>
    </form>
    </div>
</body>
</html>
