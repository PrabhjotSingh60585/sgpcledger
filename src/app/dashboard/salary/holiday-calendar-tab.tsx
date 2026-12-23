'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format, addMonths, subMonths, setYear, setMonth as setDateMonth } from 'date-fns';
import { 
  Loader2, 
  CalendarDays, 
  Landmark, 
  Sparkles, 
  Edit3, 
  ChevronLeft, 
  ChevronRight, 
  RotateCcw,
  CalendarCheck,
  CheckCircle2,
  Calendar as CalendarIcon
} from 'lucide-react';
import { syncGoogleCalendarHolidaysAction } from '@/app/actions';
import { getPunjabGovtHolidays, getSgpcHolidays } from '@/lib/punjab-sgpc-holidays';
import HolidayManagerDialog from '@/components/salary/holiday-manager-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

const MONTH_NAMES = [
  'January (ਜਨਵਰੀ)', 'February (ਫ਼ਰਵਰੀ)', 'March (ਮਾਰਚ)', 'April (ਅਪ੍ਰੈਲ)',
  'May (ਮਈ)', 'June (ਜੂਨ)', 'July (ਜੁਲਾਈ)', 'August (ਅਗਸਤ)',
  'September (ਸਤੰਬਰ)', 'October (ਅਕਤੂਬਰ)', 'November (ਨਵੰਬਰ)', 'December (ਦਸੰਬਰ)'
];

export default function HolidayCalendarTab() {
  const { holidays, updateHolidays, isLoading, currentUserProfile } = useData();
  const { toast } = useToast();
  
  const [selectedDays, setSelectedDays] = React.useState<Date[]>([]);
  const [currentMonth, setCurrentMonth] = React.useState<Date>(new Date());
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSyncingCalendar, setIsSyncingCalendar] = React.useState(false);
  const [managerOpen, setManagerOpen] = React.useState(false);

  React.useEffect(() => {
    if (holidays?.holidays) {
      const holidayDates = holidays.holidays
        .map(dateStr => {
            const parts = dateStr.split('-').map(Number);
            if (parts.length === 3) {
                const [y, m, d] = parts;
                return new Date(y, m - 1, d);
            }
            return null;
        })
        .filter((date): date is Date => date instanceof Date && !isNaN(date.getTime()));
      setSelectedDays(holidayDates);
    } else {
        setSelectedDays([]);
    }
  }, [holidays]);

  const handleCalendarSync = async () => {
    const accessToken = currentUserProfile?.gmailAccessToken;
    if (!accessToken || !currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Not Connected', description: 'Please connect your Google Account in the Receipt Matrix first.' });
      return;
    }
    setIsSyncingCalendar(true);
    try {
      const year = currentMonth.getFullYear();
      const { data, error } = await syncGoogleCalendarHolidaysAction({ accessToken, year });
      if (error) throw new Error(error);
      if (data && data.length > 0) {
        const newHolidays = data.map(dateStr => {
          const [y, m, d] = dateStr.split('-').map(Number);
          return new Date(y, m - 1, d);
        });
        setSelectedDays(prev => {
          const merged = [...prev];
          newHolidays.forEach(newDate => {
            if (!merged.some(d => format(d, 'yyyy-MM-dd') === format(newDate, 'yyyy-MM-dd'))) {
              merged.push(newDate);
            }
          });
          return merged;
        });
        toast({ title: 'Calendar Synced', description: `Loaded ${data.length} holiday(s) from your Google Calendar. Remember to click "Save Holidays".` });
      } else {
        toast({ title: 'Sync Complete', description: 'No events matching holiday keywords found in your Google Calendar for this year.' });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Sync Error', description: (e instanceof Error ? e.message : String(e)) || 'Failed to sync calendar.' });
    } finally {
      setIsSyncingCalendar(false);
    }
  };

  const handleSyncPunjabGovt = () => {
    const year = currentMonth.getFullYear();
    const pb = getPunjabGovtHolidays(year);
    const pbDates = pb.map(item => {
      const [y, m, d] = item.date.split('-').map(Number);
      return new Date(y, m - 1, d);
    });
    setSelectedDays(prev => {
      const merged = [...prev];
      pbDates.forEach(newDate => {
        if (!merged.some(d => format(d, 'yyyy-MM-dd') === format(newDate, 'yyyy-MM-dd'))) {
          merged.push(newDate);
        }
      });
      return merged;
    });
    toast({
      title: 'Punjab Govt Holidays Added',
      description: `Added ${pb.length} gazetted holidays for ${year}. Click "Save Holidays" to save.`
    });
  };

  const handleSyncSgpc = () => {
    const year = currentMonth.getFullYear();
    const sgpc = getSgpcHolidays(year);
    const sgpcDates = sgpc.map(item => {
      const [y, m, d] = item.date.split('-').map(Number);
      return new Date(y, m - 1, d);
    });
    setSelectedDays(prev => {
      const merged = [...prev];
      sgpcDates.forEach(newDate => {
        if (!merged.some(d => format(d, 'yyyy-MM-dd') === format(newDate, 'yyyy-MM-dd'))) {
          merged.push(newDate);
        }
      });
      return merged;
    });
    toast({
      title: 'Institutional / Gurpurabs Added',
      description: `Added ${sgpc.length} sacred Gurpurabs for ${year}. Click "Save Holidays" to save.`
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const dateStrings = selectedDays.map(date => format(date, 'yyyy-MM-dd'));
      await updateHolidays(dateStrings);
      toast({ title: 'Success', description: 'Holiday calendar has been saved.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not save holidays.' });
    } finally {
      setIsSaving(false);
    }
  };

  const activeYear = currentMonth.getFullYear();
  const activeMonthIdx = currentMonth.getMonth();

  const handleYearChange = (yrStr: string) => {
    const yr = parseInt(yrStr, 10);
    setCurrentMonth(prev => setYear(prev, yr));
  };

  const handleMonthChange = (mStr: string) => {
    const m = parseInt(mStr, 10);
    setCurrentMonth(prev => setDateMonth(prev, m));
  };

  const currentMonthHolidayCount = selectedDays.filter(d => 
    d.getFullYear() === activeYear && d.getMonth() === activeMonthIdx
  ).length;

  return (
    <>
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="p-2 bg-primary/10 text-primary rounded-xl">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-black">Institutional Holiday &amp; Attendance Calendar</CardTitle>
                  <p className="text-xs font-bold text-primary">ਸੰਸਥਾਗਤ ਛੁੱਟੀਆਂ ਦਾ ਕੈਲੰਡਰ ਅਤੇ ਹਾਜ਼ਰੀ ਸੂਚੀ</p>
                </div>
              </div>
              <CardDescription className="text-xs mt-1">
                Select gazetted dates and institutional holidays. Excluded from payroll deductions and calibrated for biometric logs.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setManagerOpen(true)}
                className="gap-1.5 font-bold text-xs h-9 rounded-xl"
              >
                <Edit3 className="h-4 w-4 text-primary" />
                Manage &amp; Edit Holidays (ਛੁੱਟੀਆਂ ਦੀ ਸੋਧ)
              </Button>
            </div>
          </div>

          {/* Quick Month / Year Jump Navigator */}
          <div className="mt-4 p-3 bg-muted/40 rounded-xl border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="icon" 
                className="h-8 w-8 rounded-lg"
                onClick={() => setCurrentMonth(prev => subMonths(prev, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button 
                variant="outline" 
                size="icon" 
                className="h-8 w-8 rounded-lg"
                onClick={() => setCurrentMonth(prev => addMonths(prev, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-8 text-xs font-bold gap-1 rounded-lg"
                onClick={() => setCurrentMonth(new Date())}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Today (ਅੱਜ)
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {/* Month Jump */}
              <Select value={String(activeMonthIdx)} onValueChange={handleMonthChange}>
                <SelectTrigger className="w-[180px] h-8 text-xs font-bold rounded-lg bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((name, i) => (
                    <SelectItem key={i} value={String(i)} className="text-xs font-medium">
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Year Jump */}
              <Select value={String(activeYear)} onValueChange={handleYearChange}>
                <SelectTrigger className="w-[100px] h-8 text-xs font-bold rounded-lg bg-background font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[2024, 2025, 2026, 2027, 2028].map(yr => (
                    <SelectItem key={yr} value={String(yr)} className="text-xs font-bold font-mono">
                      {yr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
                {currentMonthHolidayCount} Holidays in {format(currentMonth, 'MMMM yyyy')}
              </Badge>
              <Badge variant="secondary" className="font-mono">
                {selectedDays.length} Total All Year
              </Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex justify-center p-4">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
              Loading institutional calendar...
            </div>
          ) : (
            <div className="w-full flex justify-center">
              <Calendar
                mode="multiple"
                selected={selectedDays}
                onSelect={(days) => setSelectedDays(days || [])}
                month={currentMonth}
                onMonthChange={setCurrentMonth}
                className="rounded-2xl border shadow-sm p-4 bg-card"
              />
            </div>
          )}
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <Button onClick={handleSave} disabled={isSaving || isSyncingCalendar} className="h-9 font-bold text-xs rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white">
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                Save Holidays (ਛੁੱਟੀਆਂ ਸੁਰੱਖਿਅਤ ਕਰੋ)
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleSyncPunjabGovt} disabled={isSaving} className="h-9 text-xs font-bold rounded-xl border-blue-200 hover:bg-blue-50 text-blue-700">
                <Landmark className="mr-1.5 h-3.5 w-3.5" />
                Punjab Govt ({currentMonth.getFullYear()})
            </Button>
            <Button variant="outline" size="sm" onClick={handleSyncSgpc} disabled={isSaving} className="h-9 text-xs font-bold rounded-xl border-amber-200 hover:bg-amber-50 text-amber-700">
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                Institutional / Gurpurabs ({currentMonth.getFullYear()})
            </Button>
            <Button variant="outline" size="sm" onClick={handleCalendarSync} disabled={isSyncingCalendar || isSaving} className="h-9 text-xs font-bold rounded-xl">
                {isSyncingCalendar ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CalendarDays className="mr-1.5 h-3.5 w-3.5" />}
                Sync Google Calendar
            </Button>
          </div>
        </CardFooter>
      </Card>

      <HolidayManagerDialog
        open={managerOpen}
        onOpenChange={setManagerOpen}
        defaultYear={currentMonth.getFullYear()}
      />
    </>
  );
}