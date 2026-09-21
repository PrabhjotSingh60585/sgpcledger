using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.UI;
using RealSoftDotNet;
using System.Web.UI.WebControls;
using System.Data; 
using System.Data.SqlClient;
 

public partial class UserControl_MenuHeader : System.Web.UI.UserControl
{
    protected void Page_Load(object sender, EventArgs e)
    {
        if (!IsPostBack)
        {
            WebSocketLoader.loaddevice();
            if(Database.ismultiusers=="0")
            {
                liParallelData.Visible = true;
            }
            try
            {
               
                //int days = int.Parse(CryptoEngine.Decrypt(Session["LicenceDays"].ToString(), "Mahi@9760200500"));

                //   int Total_users =int.Parse(CryptoEngine.Decrypt(Session["Total_users"].ToString(), "Mahi@9760200500"));

                //  int Active_Employee = int.Parse(CryptoEngine.Decrypt(Session["Active_Employee"].ToString(), "Mahi@9760200500"));



                Lblsub.Text = "Software Version Rlt_API_26.1";

               
            }
            catch (Exception ddd)
            {
                Response.Redirect("Default.aspx");
            }         

            LoadMenuPermissions();
            FIllCount();
        }
    }
   
    private void LoadMenuPermissions()
    {
        
    }

    void FIllCount()
    {
        
    }
}
