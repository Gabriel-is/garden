
"use client";

import type { FC } from 'react';
import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { authService, type StoredUser, type DeviceContext, type AnsweredQuestion, type Seed } from '@/lib/authService';
import { generateEsotericQuestionsBatch, type GenerateEsotericQuestionsBatchOutput } from '@/ai/flows/generate-esoteric-questions-batch';
import { generateSeedVisualsAndName, type GenerateSeedVisualsAndNameOutput } from '@/ai/flows/generate-seed-visuals-and-name';
import { Loader2, Wand2, Milestone, HelpCircle, ChevronRight, ShieldCheck, Image as ImageIcon, Palette, Fingerprint, MapPin } from 'lucide-react';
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
import NextImage from 'next/image'; // Renamed to avoid conflict
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from '@/components/ui/skeleton';


interface CreateNewSeedDialogProps {
  currentUser: StoredUser;
  onSeedAdded: (updatedUser: StoredUser) => void;
  children: React.ReactNode; 
}

type SeedCreationStage = 'initial' | 'gatheringContext' | 'fetchingQuestions' | 'answering' | 'fetchingVisuals' | 'submitting' | 'error';

const TOTAL_QUESTIONS_TO_ANSWER = 10;

export const CreateNewSeedDialog: FC<CreateNewSeedDialogProps> = ({ currentUser, onSeedAdded, children }) => {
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
  const [aiGeneratedEmoji, setAiGeneratedEmoji] = useState(''); // Changed from aiGeneratedImageURI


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
    setAiGeneratedEmoji(''); // Reset emoji
  }, []);

  useEffect(() => {
    if (isOpen && stage === 'initial') { 
      resetState(); 
      handleStartSeedCreation();
    }
  }, [isOpen, stage, resetState]);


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
    return {name: M[0] || "Unknown", version: M[1] || "Unknown", userAgent: ua};
  };

  const handleStartSeedCreation = async () => {
    setStage('gatheringContext');
    setLoadingMessage('Gathering device and location context...');

    const browserInfo = getBrowserInfo();
    let geoData: { lat: number | null, lon: number | null, acc: number | null } = { lat: null, lon: null, acc: null };

    if (navigator.geolocation) {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000, enableHighAccuracy: true });
        });
        geoData = { lat: position.coords.latitude, lon: position.coords.longitude, acc: position.coords.accuracy };
        toast({ title: 'Location Acquired', description: `Lat: ${geoData.lat?.toFixed(4)}, Lon: ${geoData.lon?.toFixed(4)}`, variant: 'default'});
      } catch (error: any) {
        console.warn('Geolocation failed or permission denied:', error);
        toast({ title: 'Geolocation Skipped', description: error.message || 'Could not get location. Proceeding without it.', variant: 'default', duration: 5000 });
      }
    } else {
        toast({ title: 'Geolocation Not Supported', description: 'Your browser does not support geolocation. Proceeding without it.', variant: 'default' });
    }

    const currentContext: DeviceContext = {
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
        console.error("Unexpected questionsOutput:", questionsOutput);
        throw new Error('Incorrect number of questions received or questions array missing.');
      }
    } catch (err) {
      console.error("Error fetching questions:", err);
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
      handleFetchVisuals();
    }
  };

  const handleFetchVisuals = async () => {
    setStage('fetchingVisuals');
    setLoadingMessage('Consulting the AI muse for a name, color, and an emoji...');
    const inspiration = answeredQuestions.map(aq => aq.answer).join('; ');
    try {
      const visualsOutput: GenerateSeedVisualsAndNameOutput = await generateSeedVisualsAndName({ inspirationText: inspiration });
      setAiGeneratedName(visualsOutput.seedName);
      setAiGeneratedColor(visualsOutput.hexColor);
      setAiGeneratedEmoji(visualsOutput.emoji); // Set emoji
      setLoadingMessage(''); 
      setStage('submitting'); 
    } catch (err) {
      console.error("Error generating visuals:", err);
      toast({ title: 'Error Generating Seed Visuals', description: err instanceof Error ? err.message : 'Could not generate name/color/emoji.', variant: 'destructive' });
      setStage('error');
      setLoadingMessage('Failed to generate seed visuals. Please close and retry.');
    }
  };
  
  const handleFinalSubmit = async () => { 
    if (!deviceContext || answeredQuestions.length !== TOTAL_QUESTIONS_TO_ANSWER || !aiGeneratedName || !aiGeneratedColor || !aiGeneratedEmoji) {
      toast({ title: 'Error', description: 'Missing essential data for seed creation.', variant: 'destructive'});
      setStage('error');
      setLoadingMessage('Data inconsistency. Please try again.');
      return;
    }
    setLoadingMessage('Forging your new cryptographic seed...');

    const result = await authService.addSeed(
      currentUser.id,
      deviceContext,
      answeredQuestions,
      aiGeneratedName,
      aiGeneratedColor,
      aiGeneratedEmoji // Pass emoji
    );
    setLoadingMessage('');

    if (result.success && result.updatedUser) {
      toast({ title: 'Seed Created!', description: `Your new seed "${aiGeneratedName}" is ready.`, duration: 5000 });
      onSeedAdded(result.updatedUser);
      setIsOpen(false); 
    } else {
      toast({
        title: 'Failed to Create Seed',
        description: result.message || "An unknown error occurred.",
        variant: 'destructive',
      });
      setStage('error');
      setLoadingMessage('Seed creation failed. You might need to close and try again.');
    }
  };

  const progressPercentage = 
    stage === 'gatheringContext' ? 10 :
    stage === 'fetchingQuestions' ? 20 :
    stage === 'answering' ? 20 + ((currentQuestionIndex / TOTAL_QUESTIONS_TO_ANSWER) * 50) :
    stage === 'fetchingVisuals' ? 70 + 15 : 
    stage === 'submitting' && loadingMessage ? 85 + 10 : 
    stage === 'submitting' ? 100 : 
    0;
  
  const isLoading = stage === 'gatheringContext' || stage === 'fetchingQuestions' || stage === 'fetchingVisuals' || (stage === 'submitting' && !!loadingMessage);


  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="text-center space-y-4 p-8 flex flex-col items-center justify-center min-h-[300px]">
          <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
          <p className="text-lg font-semibold text-muted-foreground">{loadingMessage}</p>
          {(stage === 'gatheringContext' || stage === 'fetchingQuestions' || stage === 'fetchingVisuals') && <p className="text-sm text-muted-foreground">This may take a moment...</p>}
        </div>
      );
    }

    if (stage === 'error') {
       return (
         <Alert variant="destructive" className="my-4">
            <Milestone className="h-5 w-5" />
            <AlertTitle>An Error Occurred</AlertTitle>
            <AlertDescription>
                {loadingMessage || "Something went wrong. Please close the dialog and try again."}
            </AlertDescription>
        </Alert>
      );
    }

    if (stage === 'answering' && esotericQuestions.length > 0) {
      return (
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
          />
          <Button 
            onClick={handleAnswerSubmit} 
            className="w-full text-lg py-3 bg-primary hover:bg-primary/90 mt-4"
            disabled={!currentAnswer.trim()}
          >
            {currentQuestionIndex < TOTAL_QUESTIONS_TO_ANSWER - 1 ? 'Submit Answer & Next Question' : 'Submit Final Answer & Generate Seed Details'}
            <ChevronRight className="ml-2 h-5 w-5" />
          </Button>
        </div>
      );
    }
    
    if (stage === 'submitting' && !loadingMessage && aiGeneratedName) { 
        return (
            <div className="space-y-6 animate-in fade-in-50 duration-500 text-center">
                <h3 className="text-2xl font-semibold text-primary">Your AI-Crafted Seed Identity!</h3>
                <div className="p-6 rounded-lg shadow-xl mx-auto max-w-sm" style={{backgroundColor: aiGeneratedColor || '#f0f0f0'}}>
                    {aiGeneratedEmoji && (
                        <div className="text-6xl my-4" role="img" aria-label={aiGeneratedName || "AI Generated Seed Emoji"}>
                            {aiGeneratedEmoji}
                        </div>
                    )}
                    <p className="text-xl font-bold" style={{color: aiGeneratedColor && parseInt(aiGeneratedColor.slice(1,3),16) > 128 ? '#000' : '#FFF'}}>
                        {aiGeneratedName || "Awaiting Name..."}
                    </p>
                </div>
                <p className="text-muted-foreground">
                    This name, color, and emoji have been uniquely generated for your new seed based on your answers.
                </p>
                <Button onClick={handleFinalSubmit} className="w-full text-lg py-3 bg-green-600 hover:bg-green-700 mt-4">
                    <ShieldCheck className="mr-2 h-5 w-5"/>
                    Looks Good! Create This Seed
                </Button>
            </div>
        );
    }

    return (
      <div className="text-center text-muted-foreground p-8">
        <p>Preparing your seed creation journey...</p>
        <Skeleton className="h-8 w-3/4 mx-auto mt-4" />
        <Skeleton className="h-20 w-full mx-auto mt-2" />
        <Skeleton className="h-10 w-1/2 mx-auto mt-4" />
      </div>
    );
  };


  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if(!isLoading) setIsOpen(open); if (!open) resetState(); }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl lg:max-w-4xl max-h-[95vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center text-2xl">
            <Wand2 className="mr-3 h-7 w-7 text-primary" />
            Craft New Seed
          </DialogTitle>
          <DialogDescription>
            Embark on a journey of questions and AI creativity to forge a unique cryptographic seed.
          </DialogDescription>
        </DialogHeader>

        {stage !== 'initial' && <Progress value={progressPercentage} className="w-full my-4" />}

        <div className="flex-grow overflow-y-auto pr-2 space-y-6 min-h-[350px] flex flex-col justify-center">
          {renderContent()}
        </div>

        <DialogFooter className="pt-4 mt-auto border-t">
            <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isLoading && stage !=='submitting'}>
                    { stage === 'submitting' && !loadingMessage ? 'Discard & Close' : 'Cancel' }
                </Button>
            </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
