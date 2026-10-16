
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Loader2, CalendarDays, Landmark, Sparkles, Edit3 } from 'lucide-react';
import { syncGoogleCalendarHolidaysAction } from '@/app/actions';
import { getPunjabGovtHolidays, getSgpcHolidays } from '@/lib/punjab-sgpc-holidays';
import HolidayManagerDialog from '@/components/salary/holiday-manager-dialog';

export default function HolidayCalendarTab() {
  const { holidays, updateHolidays, isLoading, currentUserProfile } = useData();
  const { toast } = useToast();
  
  const [selectedDays, setSelectedDays] = React.useState<Date[]>([]);
  const [month, setMonth] = React.useState<Date>(new Date());
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSyncingCalendar, setIsSyncingCalendar] = React.useState(false);
  const [managerOpen, setManagerOpen] = React.useState(false);

  React.useEffect(() => {
    if (holidays?.holidays) {
      const holidayDates = holidays.holidays
        .map(dateStr => {
            const parts = dateStr.split('-').map(Number);
            if (parts.length === 3) {
                const [year, m, day] = parts;
                return new Date(year, m - 1, day);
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
      const year = month.getFullYear();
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
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Error', description: e.message || 'Failed to sync calendar.' });
    } finally {
      setIsSyncingCalendar(false);
    }
  };

  const handleSyncPunjabGovt = () => {
    const year = month.getFullYear();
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
    const year = month.getFullYear();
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
      title: 'SGPC Gurpurabs Added',
      description: `Added ${sgpc.length} sacred Gurpurabs for ${year}. Click "Save Holidays" to save.`
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const dateStrings = selectedDays.map(date => format(date, 'yyyy-MM-dd'));
      await updateHolidays(dateStrings);
      toast({ title: 'Success', description: 'Holiday calendar has been saved.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not save holidays.' });
    } finally {
      setIsSaving(false);
    }
  };
  
  const footer = (
    <p className="text-sm text-muted-foreground">
      You have selected {selectedDays.length} holiday(s).
    </p>
  );

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Institutional Holiday Calendar</CardTitle>
              <CardDescription>
                Select dates for holidays. These are automatically excluded from working day calculations in the biometric attendance system.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setManagerOpen(true)}
              className="gap-1.5 font-bold"
            >
              <Edit3 className="h-4 w-4" />
              Manage & Edit Holidays
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex justify-center">
          {isLoading ? (
            <p>Loading calendar...</p>
          ) : (
            <Calendar
              mode="multiple"
              selected={selectedDays}
              onSelect={(days) => setSelectedDays(days || [])}
              month={month}
              onMonthChange={setMonth}
              footer={footer}
              className="rounded-md border"
            />
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap gap-3">
          <Button onClick={handleSave} disabled={isSaving || isSyncingCalendar}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Holidays
          </Button>
          <Button variant="outline" onClick={handleSyncPunjabGovt} disabled={isSaving}>
              <Landmark className="mr-2 h-4 w-4 text-blue-600" />
              Punjab Govt ({month.getFullYear()})
          </Button>
          <Button variant="outline" onClick={handleSyncSgpc} disabled={isSaving}>
              <Sparkles className="mr-2 h-4 w-4 text-amber-600" />
              SGPC Gurpurabs ({month.getFullYear()})
          </Button>
          <Button variant="outline" onClick={handleCalendarSync} disabled={isSyncingCalendar || isSaving}>
              {isSyncingCalendar ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarDays className="mr-2 h-4 w-4" />}
              Sync Google Calendar
          </Button>
        </CardFooter>
      </Card>

      <HolidayManagerDialog
        open={managerOpen}
        onOpenChange={setManagerOpen}
        defaultYear={month.getFullYear()}
      />
    </>
  );
}
