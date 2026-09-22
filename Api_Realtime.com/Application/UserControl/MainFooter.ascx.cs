using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.UI;
using System.Configuration;
using System.Web.UI.WebControls;

public partial class UserControl_MainFooter : System.Web.UI.UserControl
{
    protected void Page_Load(object sender, EventArgs e)
    {
        if (!IsPostBack)
        {
            WebSocketLoader.loaddevice();
            var footerValue = ConfigurationManager.ConnectionStrings["Fotter"].ConnectionString;
            
            if (!string.IsNullOrEmpty(footerValue))
            {
                litFooter.Text = footerValue;
            }
            else
            {
                litFooter.Text = "Footer not configured.";
            }
        }
    }
}