package com.sgpcledger.app.models;

public class BudgetHead {
    private String code;
    private String nameEnglish;
    private String namePunjabi;
    private double approvedAmount;
    private String category;
    private boolean isHardStop;

    public BudgetHead(String code, String nameEnglish, String namePunjabi, double approvedAmount, String category, boolean isHardStop) {
        this.code = code;
        this.nameEnglish = nameEnglish;
        this.namePunjabi = namePunjabi;
        this.approvedAmount = approvedAmount;
        this.category = category;
        this.isHardStop = isHardStop;
    }

    public String getCode() { return code; }
    public String getNameEnglish() { return nameEnglish; }
    public String getNamePunjabi() { return namePunjabi; }
    public double getApprovedAmount() { return approvedAmount; }
    public String getCategory() { return category; }
    public boolean isHardStop() { return isHardStop; }
}
