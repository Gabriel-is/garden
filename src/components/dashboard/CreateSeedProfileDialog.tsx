
"use client";

import type { FC } from 'react';
import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input'; // Not used for answers anymore
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { authService, type StoredUser, type DeviceContext, type AnsweredQuestion } from '@/lib/authService';
import { generateEsotericQuestionsBatch, type GenerateEsotericQuestionsBatchOutput } from '@/ai/flows/generate-esoteric-questions-batch';
import { generateSeedVisualsAndName, type GenerateSeedVisualsAndNameOutput } from '@/ai/flows/generate-seed-visuals-and-name';
import { Loader2, Wand2, Milestone, HelpCircle, ChevronRight, ShieldCheck, Image as ImageIcon, Palette, Fingerprint } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import Image from 'next/image';


interface CreateNewSeedDialogProps {
  currentUser: StoredUser;
  onSeedAdded: (updatedUser: StoredUser) => void;
  children: React.ReactNode; // To wrap the trigger button
}

type SeedCreationStage = 'initial' | 'gatheringContext' | 'fetchingQuestions' | 'answering' | 'fetchingVisuals' | 'submitting' | 'error';

const TOTAL_QUESTIONS_TO_ANSWER = 10;

export const CreateSeedProfileDialog: FC<CreateNewSeedDialogProps> = ({ currentUser, onSeedAdded, children }) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState<SeedCreationStage>('initial');
  const [loadingMessage, setLoadingMessage] = useState('');
  
  const [deviceContext, setDeviceContext] = useState<DeviceContext | null>(null);
  const [esotericQuestions, setEsotericQuestions] = useState<string[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [answeredQuestions, setAnsweredQuestions] = useState<AnsweredQuestion[]>([]);

  const [aiGeneratedName, setAiGeneratedName] = useState('');
  const [aiGeneratedColor, setAiGeneratedColor] = useState('');
  const [aiGeneratedImageURI, setAiGeneratedImageURI] = useState('');

  const resetState = useCallback(() => {
    setStage('initial');
    setLoadingMessage('');
    setDeviceContext(null);
    setEsotericQuestions([]);
    setCurrentQuestionIndex(0);
    setCurrentAnswer('');
    setAnsweredQuestions([]);
    setAiGeneratedName('');
    setAiGeneratedColor('');
    setAiGeneratedImageURI('');
  }, []);

  useEffect(() => {
    if (isOpen) {
      resetState();
      handleStartSeedCreation();
    }
  }, [isOpen, resetState]);


  const getBrowserInfo = () => {
    if (typeof window === 'undefined') return { name: 'Unknown', version: 'Unknown', userAgent: 'Unknown' };
    const ua = navigator.userAgent;
    let tem, M = ua.match(/(opera|chrome|safari|firefox|msie|trident(?=\/))\/?\s*(\d+)/i) || [];
    if (/trident/i.test(M[1])) {
        tem = /\brv[ :]+(\d+)/g.exec(ua) || [];
        return { name:'IE', version:(tem[1] || ''), userAgent: ua};
    }
    if (M[1] === 'Chrome') {
        tem = ua.match(/\b(OPR|Edge?)\/(\d+)/);
        if (tem != null) return {name: tem[1].replace('OPR', 'Opera').replace('Edge', 'Edge'), version: tem[2], userAgent: ua};
    }
    M = M[2] ? [M[1], M[2]] : [navigator.appName, navigator.appVersion, '-?'];
    if ((tem = ua.match(/version\/(\d+)/i)) != null) M.splice(1, 1, tem[1]);
    return {name: M[0], version: M[1], userAgent: ua};
  };

  const handleStartSeedCreation = async () => {
    setStage('gatheringContext');
    setLoadingMessage('Gathering device and location context...');

    const browserInfo = getBrowserInfo();
    let geoData: { lat: number | null, lon: number | null, acc: number | null } = { lat: null, lon: null, acc: null };

    if (navigator.geolocation) {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 });
        });
        geoData = { lat: position.coords.latitude, lon: position.coords.longitude, acc: position.coords.accuracy };
      } catch (error) {
        console.warn('Geolocation failed or permission denied:', error);
        toast({ title: 'Geolocation Skipped', description: 'Could not get location. Proceeding without it.', variant: 'default' });
      }
    }

    const currentContext: DeviceContext = {
      // IP address is mocked client-side. A real app would get this server-side.
      ipAddress: `127.0.0.1_mocked_client_${Math.random().toString(36).substring(7)}`,
      latitude: geoData.lat,
      longitude: geoData.lon,
      accuracy: geoData.acc,
      userAgent: browserInfo.userAgent,
      browserName: browserInfo.name,
      browserVersion: browserInfo.version,
      dateTimeUTC: new Date().toISOString(),
      userEmail: currentUser.email,
    };
    setDeviceContext(currentContext);
    
    setStage('fetchingQuestions');
    setLoadingMessage('Summoning esoteric questions from the digital ether...');
    try {
      const questionsOutput: GenerateEsotericQuestionsBatchOutput = await generateEsotericQuestionsBatch();
      if (questionsOutput && questionsOutput.questions && questionsOutput.questions.length === TOTAL_QUESTIONS_TO_ANSWER) {
        setEsotericQuestions(questionsOutput.questions);
        setStage('answering');
        setLoadingMessage('');
      } else {
        throw new Error('Incorrect number of questions received.');
      }
    } catch (err) {
      toast({ title: 'Error Fetching Questions', description: err instanceof Error ? err.message : 'Could not load questions. Please try again.', variant: 'destructive' });
      setStage('error');
      setLoadingMessage('Failed to fetch questions. Please close and retry.');
    }
  };

  const handleAnswerSubmit = () => {
    if (!currentAnswer.trim()) {
      toast({ title: 'Empty Answer', description: 'Please provide an answer to the question.', variant: 'destructive'});
      return;
    }
    const newAnsweredQuestion: AnsweredQuestion = {
      question: esotericQuestions[currentQuestionIndex],
      answer: currentAnswer.trim(),
      timestamp: Date.now(),
    };
    setAnsweredQuestions(prev => [...prev, newAnsweredQuestion]);
    setCurrentAnswer('');

    if (currentQuestionIndex < TOTAL_QUESTIONS_TO_ANSWER - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
    } else {
      // All questions answered, move to fetching visuals
      handleFetchVisuals();
    }
  };

  const handleFetchVisuals = async () => {
    setStage('fetchingVisuals');
    setLoadingMessage('Consulting the AI muse for a name, color, and an image...');
    // Create inspiration text from answers
    const inspiration = answeredQuestions.map(aq => aq.answer).join('; ');
    try {
      const visualsOutput: GenerateSeedVisualsAndNameOutput = await generateSeedVisualsAndName({ inspirationText: inspiration });
      setAiGeneratedName(visualsOutput.seedName);
      setAiGeneratedColor(visualsOutput.hexColor);
      setAiGeneratedImageURI(visualsOutput.imageURI);
      setStage('submitting'); // Or a review stage if needed
      handleFinalSubmit(visualsOutput.seedName, visualsOutput.hexColor, visualsOutput.imageURI);
    } catch (err) {
      toast({ title: 'Error Generating Seed Visuals', description: err instanceof Error ? err.message : 'Could not generate name/color/image. Please try again.', variant: 'destructive' });
      setStage('error');
      setLoadingMessage('Failed to generate seed visuals. Please close and retry.');
    }
  };
  
  const handleFinalSubmit = async (name: string, color: string, imageURI: string) => {
    if (!deviceContext || answeredQuestions.length !== TOTAL_QUESTIONS_TO_ANSWER) {
      toast({ title: 'Error', description: 'Missing context or not all questions answered.', variant: 'destructive'});
      setStage('error');
      return;
    }
    setStage('submitting');
    setLoadingMessage('Forging your new cryptographic seed...');

    const result = await authService.addSaltProfile(
      currentUser.id,
      deviceContext,
      answeredQuestions,
      name,
      color,
      imageURI
    );

    if (result.success && result.updatedUser) {
      toast({ title: 'Seed Profile Created!', description: `Your new seed "${name}" is ready.`, duration: 5000 });
      onSeedAdded(result.updatedUser);
      setIsOpen(false); 
    } else {
      toast({
        title: 'Failed to Create Seed',
        description: result.message || "An unknown error occurred.",
        variant: 'destructive',
      });
      setStage('error'); // Keep dialog open on error to allow retry or see message
      setLoadingMessage('Seed creation failed. You might need to close and try again.');
    }
  };

  const progressPercentage = stage === 'answering' ? ((currentQuestionIndex + 1) / TOTAL_QUESTIONS_TO_ANSWER) * 100 :
                             stage === 'fetchingVisuals' || stage === 'submitting' ? 100 : 0;
  
  const isLoading = stage === 'gatheringContext' || stage === 'fetchingQuestions' || stage === 'fetchingVisuals' || stage === 'submitting';

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if(!isLoading) setIsOpen(open); }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl lg:max-w-4xl max-h-[95vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center text-2xl">
            <Wand2 className="mr-3 h-7 w-7 text-primary" />
            Craft New Seed Profile
          </DialogTitle>
          <DialogDescription>
            Embark on a journey of questions and AI creativity to forge a unique cryptographic seed.
          </DialogDescription>
        </DialogHeader>

        <Progress value={progressPercentage} className="w-full my-4" />

        <div className="flex-grow overflow-y-auto pr-2 space-y-6 min-h-[300px] flex flex-col justify-center">
          {isLoading && (
            <div className="text-center space-y-4 p-8">
              <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
              <p className="text-lg font-semibold text-muted-foreground">{loadingMessage}</p>
            </div>
          )}

          {stage === 'error' && !isLoading && (
             <Alert variant="destructive" className="my-4">
                <Milestone className="h-5 w-5" />
                <AlertTitle>An Error Occurred</AlertTitle>
                <AlertDescription>
                    {loadingMessage || "Something went wrong. Please close the dialog and try again."}
                </AlertDescription>
            </Alert>
          )}

          {stage === 'answering' && esotericQuestions.length > 0 && !isLoading && (
            <div className="space-y-4 animate-in fade-in-50 duration-500">
              <p className="text-sm text-muted-foreground text-center">Question {currentQuestionIndex + 1} of {TOTAL_QUESTIONS_TO_ANSWER}</p>
              <h3 className="text-xl font-semibold text-center leading-relaxed p-4 bg-muted rounded-lg shadow">
                {esotericQuestions[currentQuestionIndex]}
              </h3>
              <Textarea
                placeholder="Type your profound or playful answer here..."
                value={currentAnswer}
                onChange={(e) => setCurrentAnswer(e.target.value)}
                rows={5}
                className="text-base p-4 focus:ring-accent focus:border-accent shadow-sm"
                disabled={isLoading}
              />
              <Button 
                onClick={handleAnswerSubmit} 
                className="w-full text-lg py-6 bg-primary hover:bg-primary/90 mt-4"
                disabled={isLoading || !currentAnswer.trim()}
              >
                {currentQuestionIndex < TOTAL_QUESTIONS_TO_ANSWER - 1 ? 'Submit Answer & Next Question' : 'Submit Final Answer & Create Seed'}
                <ChevronRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="pt-4 mt-auto border-t">
            <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isLoading}>Cancel</Button>
            </DialogClose>
            {/* Submit button is part of the flow now */}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
